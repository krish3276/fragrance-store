const crypto = require("crypto");
const mongoose = require("mongoose");
const Order = require("../Models/order");
const WebhookEvent = require("../Models/webhookEvent");
const AppError = require("../utils/AppError");
const { sendSuccess } = require("../utils/apiResponse");
const {
    getRazorpayClient,
    verifyCheckoutSignature,
    verifyWebhookSignature,
    createIdempotentRefund
} = require("../utils/razorpayClient");
const {
    validateAndMatchCapturedPayment,
    processRazorpayPaymentSuccess
} = require("../services/paymentService");
const { applyOrderRefundResponse } = require("../services/refundService");
const { nudgeWebhookWorker } = require("../workers/backgroundWorkers");
const { sendOrderConfirmationEmail } = require("../services/emailService");

const STALE_ORDER_CREATION_MS = 30 * 1000;
const WEBHOOK_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SUPPORTED_WEBHOOK_EVENTS = new Set([
    "payment.captured",
    "payment.failed",
    "payment.authorized",
    "refund.processed",
    "refund.failed"
]);

/**
 * POST /api/payments/razorpay/create-order
 * Concurrency-safe, fenced Razorpay gateway order creation (NotCreated -> Creating -> Created).
 */
const createRazorpayOrder = async (req, res, next) => {
    try {
        const { orderNumber } = req.body;
        if (!orderNumber || String(orderNumber).trim().length > 40) {
            throw new AppError("Valid orderNumber (<= 40 chars) is required", 400, "VALIDATION_ERROR");
        }

        const order = await Order.findOne({ orderNumber: String(orderNumber).trim() });
        if (!order) {
            throw new AppError("Order not found", 404, "NOT_FOUND");
        }

        if (!order.user.equals(req.userId)) {
            throw new AppError("Access denied for this order", 403, "FORBIDDEN");
        }

        if (order.paymentMethod !== "Razorpay" || order.orderStatus !== "Pending" || order.paymentStatus !== "Pending") {
            throw new AppError("Order is not eligible for Razorpay payment", 409, "INVALID_ORDER_STATUS");
        }

        if (!order.paymentExpiresAt || order.paymentExpiresAt <= new Date()) {
            throw new AppError("Order payment window has expired", 409, "ORDER_EXPIRED");
        }

        if (order.totalAmount < 100) {
            throw new AppError("Order amount is below Razorpay minimum (100 paise)", 400, "AMOUNT_BELOW_GATEWAY_MINIMUM");
        }

        if (order.paymentDetails?.orderCreationStatus === "Created" && order.paymentDetails?.razorpayOrderId) {
            return sendSuccess(res, {
                statusCode: 200,
                message: "Razorpay order fetched successfully",
                data: {
                    razorpayOrderId: order.paymentDetails.razorpayOrderId,
                    amount: order.totalAmount,
                    currency: "INR",
                    keyId: process.env.RAZORPAY_KEY_ID
                }
            });
        }

        const creationAttemptId = crypto.randomUUID();
        const staleThreshold = new Date(Date.now() - STALE_ORDER_CREATION_MS);

        const claimed = await Order.findOneAndUpdate(
            {
                _id: order._id,
                orderStatus: "Pending",
                paymentStatus: "Pending",
                $expr: { $gt: ["$paymentExpiresAt", "$$NOW"] },
                $or: [
                    { "paymentDetails.orderCreationStatus": { $in: ["NotCreated", null, undefined] } },
                    {
                        "paymentDetails.orderCreationStatus": "Creating",
                        "paymentDetails.orderCreationStartedAt": { $lte: staleThreshold }
                    }
                ]
            },
            {
                $set: {
                    "paymentDetails.orderCreationStatus": "Creating",
                    "paymentDetails.creationAttemptId": creationAttemptId,
                    "paymentDetails.orderCreationStartedAt": new Date()
                }
            },
            { returnDocument: "after" }
        );

        if (!claimed) {
            const refreshed = await Order.findById(order._id);
            if (refreshed?.paymentDetails?.orderCreationStatus === "Created" && refreshed?.paymentDetails?.razorpayOrderId) {
                return sendSuccess(res, {
                    statusCode: 200,
                    message: "Razorpay order fetched successfully",
                    data: {
                        razorpayOrderId: refreshed.paymentDetails.razorpayOrderId,
                        amount: refreshed.totalAmount,
                        currency: "INR",
                        keyId: process.env.RAZORPAY_KEY_ID
                    }
                });
            }

            throw new AppError(
                "Razorpay order creation is already in progress",
                409,
                "PAYMENT_ORDER_CREATION_IN_PROGRESS"
            );
        }

        const client = getRazorpayClient();
        let gwOrder = null;

        const findValidExistingGwOrder = async () => {
            const list = await client.orders.all({ receipt: claimed.orderNumber });
            const items = Array.isArray(list?.items) ? list.items : [];
            return items.find(
                (o) =>
                    o.receipt === claimed.orderNumber &&
                    o.amount === claimed.totalAmount &&
                    o.currency === "INR"
            );
        };

        // If reclaiming a stale Creating lock, check Razorpay first to avoid orphan gateway orders
        if (order.paymentDetails?.orderCreationStatus === "Creating") {
            gwOrder = await findValidExistingGwOrder();
        }

        if (!gwOrder) {
            try {
                gwOrder = await client.orders.create({
                    amount: claimed.totalAmount,
                    currency: "INR",
                    receipt: claimed.orderNumber
                });
            } catch (err) {
                gwOrder = await findValidExistingGwOrder();
                if (!gwOrder) throw err;
            }
        }

        // Fenced save: persist only if creationAttemptId still matches our claim
        const savedOrder = await Order.findOneAndUpdate(
            {
                _id: claimed._id,
                "paymentDetails.orderCreationStatus": "Creating",
                "paymentDetails.creationAttemptId": creationAttemptId
            },
            {
                $set: {
                    "paymentDetails.orderCreationStatus": "Created",
                    "paymentDetails.razorpayOrderId": gwOrder.id
                }
            },
            { returnDocument: "after" }
        );

        const finalOrder = savedOrder || (await Order.findById(claimed._id));
        const finalRazorpayOrderId = finalOrder?.paymentDetails?.razorpayOrderId;

        if (!finalRazorpayOrderId) {
            throw new AppError("Failed to persist Razorpay order ID", 500, "PAYMENT_ORDER_PERSIST_FAILED");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Razorpay order ready",
            data: {
                razorpayOrderId: finalRazorpayOrderId,
                amount: claimed.totalAmount,
                currency: "INR",
                keyId: process.env.RAZORPAY_KEY_ID
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/payments/razorpay/verify
 * Verifies checkout signature, fetches payment from Razorpay, and delegates to shared payment processor.
 */
const verifyRazorpayPayment = async (req, res, next) => {
    try {
        const {
            orderNumber,
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature
        } = req.body;

        if (!orderNumber || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            throw new AppError(
                "orderNumber, razorpay_order_id, razorpay_payment_id, and razorpay_signature are required",
                400,
                "VALIDATION_ERROR"
            );
        }

        const order = await Order.findOne({ orderNumber: String(orderNumber).trim() });
        if (!order) {
            throw new AppError("Order not found", 404, "NOT_FOUND");
        }

        if (!order.user.equals(req.userId)) {
            throw new AppError("Access denied for this order", 403, "FORBIDDEN");
        }

        if (order.paymentDetails?.razorpayOrderId && order.paymentDetails.razorpayOrderId !== razorpay_order_id) {
            throw new AppError("Razorpay order ID mismatch", 400, "PAYMENT_ORDER_MISMATCH");
        }

        const isSignatureValid = verifyCheckoutSignature({
            razorpayOrderId: razorpay_order_id,
            razorpayPaymentId: razorpay_payment_id,
            razorpaySignature: razorpay_signature
        });

        if (!isSignatureValid) {
            throw new AppError("Invalid payment signature", 400, "INVALID_PAYMENT_SIGNATURE");
        }

        const client = getRazorpayClient();
        let payment = await client.payments.fetch(razorpay_payment_id);

        if (payment.status === "authorized") {
            if (String(process.env.RAZORPAY_MANUAL_CAPTURE || "false").toLowerCase() === "true") {
                if (
                    payment.order_id === razorpay_order_id &&
                    payment.amount === order.totalAmount &&
                    payment.currency === "INR" &&
                    order.paymentExpiresAt &&
                    order.paymentExpiresAt > new Date()
                ) {
                    payment = await client.payments.capture(razorpay_payment_id, order.totalAmount, "INR");
                }
            } else {
                return sendSuccess(res, {
                    statusCode: 202,
                    message: "Payment is authorized and awaiting capture confirmation",
                    data: {
                        orderNumber: order.orderNumber,
                        status: "authorized"
                    }
                });
            }
        }

        if (payment.status !== "captured") {
            throw new AppError(
                `Payment is in '${payment.status}' state and not captured`,
                400,
                "PAYMENT_NOT_CAPTURED"
            );
        }

        const { matchedOrder } = await validateAndMatchCapturedPayment(payment, {
            expectedOrderNumber: order.orderNumber,
            isWebhook: false
        });

        const { order: finalOrder } = await processRazorpayPaymentSuccess(matchedOrder, payment, {
            signature: razorpay_signature,
            isWebhook: false
        });

        void sendOrderConfirmationEmail({ order: finalOrder });

        return sendSuccess(res, {
            statusCode: 200,
            message: "Payment verified successfully",
            data: { order: finalOrder }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/payments/razorpay/webhook
 * Fast-ack (< 5s) raw-body signature verification + strict PII-free durable WebhookEvent persistence.
 */
const handleRazorpayWebhook = async (req, res, next) => {
    try {
        const signature = req.headers["x-razorpay-signature"];
        const eventId = req.headers["x-razorpay-event-id"];

        if (!Buffer.isBuffer(req.body)) {
            throw new AppError("Webhook raw body is required", 400, "INVALID_WEBHOOK_BODY");
        }

        if (!verifyWebhookSignature(req.body, signature)) {
            throw new AppError("Invalid webhook signature", 400, "INVALID_WEBHOOK_SIGNATURE");
        }

        if (!eventId || typeof eventId !== "string" || eventId.trim() === "") {
            throw new AppError("Missing x-razorpay-event-id header", 400, "MISSING_WEBHOOK_EVENT_ID");
        }

        let parsed;
        try {
            parsed = JSON.parse(req.body.toString("utf8"));
        } catch {
            throw new AppError("Malformed JSON webhook payload", 400, "INVALID_JSON");
        }

        const eventType = parsed?.event;
        if (!eventType || typeof eventType !== "string") {
            throw new AppError("Missing webhook event type", 400, "VALIDATION_ERROR");
        }

        // Valid signed Razorpay events outside the allowlist are recorded as Processed no-ops
        if (!SUPPORTED_WEBHOOK_EVENTS.has(eventType)) {
            try {
                await WebhookEvent.create({
                    eventId: eventId.trim(),
                    eventType,
                    normalizedPayload: { eventType },
                    status: "Processed",
                    processedAt: new Date(),
                    expiresAt: new Date(Date.now() + WEBHOOK_TTL_MS),
                    attempts: 0
                });
            } catch (err) {
                if (err.code !== 11000) throw err;
            }

            return sendSuccess(res, {
                statusCode: 200,
                message: "Webhook event acknowledged",
                data: { received: true }
            });
        }

        const paymentEntity = parsed?.payload?.payment?.entity;
        const refundEntity = parsed?.payload?.refund?.entity;
        const entity = refundEntity || paymentEntity || {};
        const notes = entity.notes && typeof entity.notes === "object" ? entity.notes : {};

        const normalizedPayload = {
            eventType,
            razorpayOrderId: paymentEntity?.order_id || entity.order_id || null,
            razorpayPaymentId: refundEntity ? refundEntity.payment_id : paymentEntity?.id || null,
            refundId: refundEntity?.id || null,
            amount: entity.amount ?? null,
            currency: entity.currency || null,
            status: entity.status || null,
            receipt: entity.receipt || null,
            internalRefundId: notes.internalRefundId || null,
            orderNumber: notes.orderNumber || null
        };

        try {
            await WebhookEvent.create({
                eventId: eventId.trim(),
                eventType,
                normalizedPayload,
                status: "Received",
                attempts: 0,
                nextAttemptAt: new Date()
            });
        } catch (err) {
            if (err.code === 11000) {
                return sendSuccess(res, {
                    statusCode: 200,
                    message: "Webhook event already received",
                    data: { received: true }
                });
            }
            throw err;
        }

        // Non-blocking fast-path nudge; startup + periodic poller guarantees delivery even on crash
        setImmediate(() => {
            nudgeWebhookWorker();
        });

        return sendSuccess(res, {
            statusCode: 200,
            message: "Webhook event accepted",
            data: { received: true }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/admin/orders/:orderId/refund/retry
 * Atomically claims Failed -> Initiated with a new internalRefundId and retries Razorpay refund.
 */
const adminRetryOrderRefund = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(orderId)) {
            throw new AppError("Invalid orderId", 400, "INVALID_ID");
        }

        const existing = await Order.findById(orderId);
        if (!existing) {
            throw new AppError("Order not found", 404, "NOT_FOUND");
        }

        const newInternalRefundId = crypto.randomUUID();
        const refundAmount = existing.paymentDetails?.refundAmount ?? existing.totalAmount;
        const newPayload = {
            amount: refundAmount,
            receipt: newInternalRefundId,
            notes: {
                internalRefundId: newInternalRefundId,
                orderNumber: existing.orderNumber
            }
        };

        const claimed = await Order.findOneAndUpdate(
            {
                _id: orderId,
                orderStatus: "Cancelled",
                paymentStatus: "Paid",
                "paymentDetails.refundStatus": "Failed"
            },
            {
                $set: {
                    "paymentDetails.refundStatus": "Initiated",
                    "paymentDetails.internalRefundId": newInternalRefundId,
                    "paymentDetails.refundRequestPayload": newPayload,
                    "paymentDetails.refundInitiatedAt": new Date()
                },
                $unset: { "paymentDetails.refundFailureReason": 1 }
            },
            { returnDocument: "after" }
        );

        if (!claimed) {
            throw new AppError(
                "Order is not in a retryable Failed refund state or a retry is already in progress",
                409,
                "REFUND_RETRY_NOT_ALLOWED"
            );
        }

        try {
            const apiResult = await createIdempotentRefund(
                claimed.paymentDetails.razorpayPaymentId,
                newPayload,
                newInternalRefundId
            );
            await applyOrderRefundResponse(claimed._id, newInternalRefundId, apiResult);
        } catch (err) {
            console.warn(`[WARN] Admin refund retry network uncertainty for orderId=${claimed._id}: ${err.message}`);
        }

        const finalOrder = await Order.findById(orderId);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Refund retry initiated",
            data: { order: finalOrder }
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createRazorpayOrder,
    verifyRazorpayPayment,
    handleRazorpayWebhook,
    adminRetryOrderRefund
};
