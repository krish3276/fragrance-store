const Cart = require("../Models/cart");
const Order = require("../Models/order");
const PaymentAnomaly = require("../Models/paymentAnomaly");
const AppError = require("../utils/AppError");
const { runInTransaction } = require("../utils/transaction");
const { getRazorpayClient } = require("../utils/razorpayClient");
const {
    restoreOrderReservations,
    processOrderRefund,
    upsertAndTriggerAnomalyRefund
} = require("./refundService");

const MAX_CART_CLEAR_RETRIES = 3;

/**
 * Quantity-preserving, duplicate-safe, and __v-guarded selective cart clearing.
 * Never removes more than orderedQty, preserving quantities added concurrently after checkout.
 */
const selectivelyClearCart = async (userId, orderedItems = [], session = null) => {
    if (!orderedItems || orderedItems.length === 0) return;

    const orderedQtyMap = new Map();
    for (const item of orderedItems) {
        const key = `${String(item.product)}:${String(item.variantId)}`;
        orderedQtyMap.set(key, (orderedQtyMap.get(key) || 0) + Number(item.quantity));
    }

    for (let attempt = 0; attempt < MAX_CART_CLEAR_RETRIES; attempt += 1) {
        const query = Cart.findOne({ user: userId });
        const cart = session ? await query.session(session) : await query;
        if (!cart || !cart.items || cart.items.length === 0) {
            return;
        }

        const remainingMap = new Map(orderedQtyMap);
        const updatedItems = [];

        for (const entry of cart.items) {
            const key = `${String(entry.product)}:${String(entry.variantId)}`;
            const remaining = remainingMap.get(key) || 0;

            if (remaining <= 0) {
                updatedItems.push(entry);
                continue;
            }

            if (entry.quantity > remaining) {
                updatedItems.push({
                    product: entry.product,
                    variantId: entry.variantId,
                    quantity: entry.quantity - remaining
                });
                remainingMap.set(key, 0);
            } else {
                remainingMap.set(key, remaining - entry.quantity);
            }
        }

        const filter = { _id: cart._id, __v: cart.__v };
        const update = { $set: { items: updatedItems }, $inc: { __v: 1 } };
        const options = { returnDocument: "after", ...(session ? { session } : {}) };

        const saved = await Cart.findOneAndUpdate(filter, update, options);
        if (saved) {
            return;
        }
    }

    throw new AppError(
        "Cart was modified concurrently while clearing ordered items",
        409,
        "CART_CONFLICT_RETRY"
    );
};

/**
 * Shared order matching + 5-invariant crash-heal + amount/currency validation.
 */
const validateAndMatchCapturedPayment = async (payment, { expectedOrderNumber = null, isWebhook = false } = {}) => {
    let order = await Order.findOne({ "paymentDetails.razorpayOrderId": payment.order_id });

    // Crash-heal fallback: look up Razorpay order receipt and validate all 5 invariants
    if (!order && payment.order_id) {
        const client = getRazorpayClient();
        const gwOrder = await client.orders.fetch(payment.order_id);

        if (gwOrder && gwOrder.receipt) {
            const candidate = await Order.findOne({
                orderNumber: gwOrder.receipt,
                paymentMethod: "Razorpay"
            });

            if (
                candidate &&
                gwOrder.receipt === candidate.orderNumber &&
                gwOrder.amount === candidate.totalAmount &&
                gwOrder.currency === "INR" &&
                candidate.paymentMethod === "Razorpay" &&
                ["NotCreated", "Creating"].includes(candidate.paymentDetails?.orderCreationStatus || "NotCreated") &&
                !candidate.paymentDetails?.razorpayOrderId
            ) {
                order = await Order.findOneAndUpdate(
                    {
                        _id: candidate._id,
                        "paymentDetails.razorpayOrderId": { $in: [null, "", undefined] }
                    },
                    {
                        $set: {
                            "paymentDetails.razorpayOrderId": payment.order_id,
                            "paymentDetails.orderCreationStatus": "Created"
                        }
                    },
                    { returnDocument: "after" }
                ) || (await Order.findById(candidate._id));
            }
        }
    }

    if (!order) {
        if (isWebhook) {
            await upsertAndTriggerAnomalyRefund({
                type: "UNMATCHED_ORDER",
                razorpayOrderId: payment.order_id,
                razorpayPaymentId: payment.id,
                capturedAmount: payment.amount,
                currency: payment.currency,
                reason: "Captured payment could not be matched to any internal order"
            });
            return { matchedOrder: null, anomalyTriggered: true };
        }
        throw new AppError(
            "Payment does not belong to any valid order",
            400,
            "PAYMENT_ORDER_MISMATCH"
        );
    }

    if (expectedOrderNumber && order.orderNumber !== expectedOrderNumber) {
        throw new AppError(
            "Payment order does not match requested orderNumber",
            400,
            "PAYMENT_ORDER_MISMATCH"
        );
    }

    if (payment.amount !== order.totalAmount || payment.currency !== "INR") {
        await upsertAndTriggerAnomalyRefund({
            type: "AMOUNT_OR_CURRENCY_MISMATCH",
            orderId: order._id,
            orderNumber: order.orderNumber,
            razorpayOrderId: payment.order_id,
            razorpayPaymentId: payment.id,
            expectedAmount: order.totalAmount,
            capturedAmount: payment.amount,
            currency: payment.currency,
            reason: `Expected ${order.totalAmount} INR, captured ${payment.amount} ${payment.currency}`
        });

        if (!isWebhook) {
            throw new AppError(
                "Payment amount or currency mismatch detected; refund initiated",
                400,
                "PAYMENT_MISMATCH_REFUND_INITIATED"
            );
        }
        return { matchedOrder: order, anomalyTriggered: true };
    }

    return { matchedOrder: order, anomalyTriggered: false };
};

/**
 * Handles late capture (Case A: already cancelled, Case B: expired pending) with auto-refund.
 */
const handleLateCapture = async (orderId, payment, signature = undefined) => {
    const updated = await runInTransaction(async (session) => {
        const current = await Order.findById(orderId).session(session);
        if (!current) return null;

        // Case A: Expiry job or cancellation already cancelled the order -> Cancelled + Failed -> Paid + Refund Pending
        if (current.orderStatus === "Cancelled" && current.paymentStatus === "Failed") {
            return Order.findOneAndUpdate(
                { _id: orderId, orderStatus: "Cancelled", paymentStatus: "Failed" },
                {
                    $set: {
                        paymentStatus: "Paid",
                        "paymentDetails.provider": "Razorpay",
                        "paymentDetails.razorpayPaymentId": payment.id,
                        "paymentDetails.razorpayOrderId": payment.order_id,
                        ...(signature ? { "paymentDetails.razorpaySignature": signature } : {}),
                        "paymentDetails.status": "captured_late",
                        "paymentDetails.paidAt": new Date(),
                        "paymentDetails.refundStatus": "Pending",
                        "paymentDetails.refundAmount": current.totalAmount
                    }
                },
                { session, returnDocument: "after" }
            );
        }

        // Case B: Expiry job hasn't run yet, but $$NOW >= paymentExpiresAt
        if (current.orderStatus === "Pending" && current.paymentStatus === "Pending") {
            const cancelledLate = await Order.findOneAndUpdate(
                {
                    _id: orderId,
                    orderStatus: "Pending",
                    paymentStatus: "Pending",
                    $expr: { $lte: ["$paymentExpiresAt", "$$NOW"] }
                },
                {
                    $set: {
                        orderStatus: "Cancelled",
                        cancelledAt: new Date(),
                        cancellationReason: "Payment expired (late capture)",
                        paymentStatus: "Paid",
                        "paymentDetails.provider": "Razorpay",
                        "paymentDetails.razorpayPaymentId": payment.id,
                        "paymentDetails.razorpayOrderId": payment.order_id,
                        ...(signature ? { "paymentDetails.razorpaySignature": signature } : {}),
                        "paymentDetails.status": "captured_late",
                        "paymentDetails.paidAt": new Date(),
                        "paymentDetails.refundStatus": "Pending",
                        "paymentDetails.refundAmount": current.totalAmount
                    }
                },
                { session, returnDocument: "after" }
            );

            if (cancelledLate) {
                await restoreOrderReservations(cancelledLate, session);
                return cancelledLate;
            }
        }

        return null;
    });

    if (updated && updated.paymentDetails?.refundStatus === "Pending") {
        await processOrderRefund(updated._id).catch((err) => {
            console.warn(`[WARN] Late capture refund deferred for orderId=${updated._id}: ${err.message}`);
        });
        return Order.findById(updated._id);
    }

    return updated;
};

/**
 * Shared idempotent confirmation of a captured Razorpay payment.
 */
const processRazorpayPaymentSuccess = async (order, payment, { signature = undefined, isWebhook = false } = {}) => {
    // Fast-path idempotency & duplicate capture checks
    if (["Paid", "Refunded"].includes(order.paymentStatus)) {
        if (order.paymentDetails?.razorpayPaymentId === payment.id) {
            return { order, outcome: "ALREADY_PROCESSED" };
        }
        if (order.paymentDetails?.razorpayPaymentId) {
            await upsertAndTriggerAnomalyRefund({
                type: "DUPLICATE_CAPTURE",
                orderId: order._id,
                orderNumber: order.orderNumber,
                razorpayOrderId: payment.order_id,
                razorpayPaymentId: payment.id,
                expectedAmount: order.totalAmount,
                capturedAmount: payment.amount,
                currency: payment.currency,
                reason: `Duplicate captured payment ${payment.id}; original payment was ${order.paymentDetails.razorpayPaymentId}`
            });
            return { order, outcome: "DUPLICATE_CAPTURE" };
        }
    }

    // Attempt normal confirmation within paymentExpiresAt using DB server time $$NOW
    const confirmedOrder = await runInTransaction(async (session) => {
        const confirmed = await Order.findOneAndUpdate(
            {
                _id: order._id,
                orderStatus: "Pending",
                paymentStatus: "Pending",
                $expr: { $gt: ["$paymentExpiresAt", "$$NOW"] }
            },
            {
                $set: {
                    paymentStatus: "Paid",
                    orderStatus: "Confirmed",
                    couponReservationStatus: order.couponCode ? "Used" : order.couponReservationStatus,
                    "paymentDetails.provider": "Razorpay",
                    "paymentDetails.razorpayOrderId": payment.order_id,
                    "paymentDetails.razorpayPaymentId": payment.id,
                    ...(signature ? { "paymentDetails.razorpaySignature": signature } : {}),
                    "paymentDetails.status": "captured",
                    "paymentDetails.paidAt": new Date()
                }
            },
            { session, returnDocument: "after" }
        );

        if (!confirmed) {
            return null;
        }

        await selectivelyClearCart(confirmed.user, confirmed.items, session);
        return confirmed;
    });

    if (confirmedOrder) {
        return { order: confirmedOrder, outcome: "CONFIRMED" };
    }

    // Normal confirmation returned null -> fresh-read Order outside stale snapshot
    const freshOrder = await Order.findById(order._id);
    if (!freshOrder) {
        throw new AppError("Order not found", 404, "NOT_FOUND");
    }

    if (["Paid", "Refunded"].includes(freshOrder.paymentStatus)) {
        if (freshOrder.paymentDetails?.razorpayPaymentId === payment.id) {
            return { order: freshOrder, outcome: "ALREADY_PROCESSED" };
        }
        await upsertAndTriggerAnomalyRefund({
            type: "DUPLICATE_CAPTURE",
            orderId: freshOrder._id,
            orderNumber: freshOrder.orderNumber,
            razorpayOrderId: payment.order_id,
            razorpayPaymentId: payment.id,
            expectedAmount: freshOrder.totalAmount,
            capturedAmount: payment.amount,
            currency: payment.currency,
            reason: `Concurrent duplicate capture ${payment.id}; original payment was ${freshOrder.paymentDetails?.razorpayPaymentId}`
        });
        return { order: freshOrder, outcome: "DUPLICATE_CAPTURE" };
    }

    // Late capture policy (Cancelled or expired)
    const lateRefundedOrder = await handleLateCapture(freshOrder._id, payment, signature);
    if (!isWebhook) {
        throw new AppError(
            "Order payment window expired; automatic refund has been initiated",
            409,
            "ORDER_EXPIRED_REFUND_INITIATED"
        );
    }

    return { order: lateRefundedOrder || freshOrder, outcome: "LATE_CAPTURE_REFUND" };
};

/**
 * Processes a normalized WebhookEvent payload idempotently (called by background worker).
 */
const processWebhookEventPayload = async (normalizedPayload) => {
    const {
        eventType,
        razorpayOrderId,
        razorpayPaymentId,
        refundId,
        amount,
        currency,
        internalRefundId,
        receipt
    } = normalizedPayload;

    if (eventType === "payment.captured") {
        const client = getRazorpayClient();
        const payment = await client.payments.fetch(razorpayPaymentId);
        if (!payment || payment.status !== "captured") {
            return;
        }

        const { matchedOrder, anomalyTriggered } = await validateAndMatchCapturedPayment(payment, {
            isWebhook: true
        });
        if (anomalyTriggered || !matchedOrder) return;

        await processRazorpayPaymentSuccess(matchedOrder, payment, { isWebhook: true });
        return;
    }

    if (eventType === "payment.failed") {
        const order = await Order.findOne({ "paymentDetails.razorpayOrderId": razorpayOrderId });
        if (!order) return;

        await Order.findOneAndUpdate(
            {
                _id: order._id,
                orderStatus: "Pending",
                paymentStatus: "Pending",
                $expr: { $gt: ["$paymentExpiresAt", "$$NOW"] }
            },
            { $set: { "paymentDetails.status": "attempt_failed" } },
            { returnDocument: "after" }
        );
        return;
    }

    if (eventType === "payment.authorized") {
        // Never confirm on authorized. Capture only if manual capture is explicitly enabled.
        if (String(process.env.RAZORPAY_MANUAL_CAPTURE || "false").toLowerCase() === "true") {
            const order = await Order.findOne({
                "paymentDetails.razorpayOrderId": razorpayOrderId,
                orderStatus: "Pending",
                paymentStatus: "Pending",
                $expr: { $gt: ["$paymentExpiresAt", "$$NOW"] }
            });
            if (order && amount === order.totalAmount && currency === "INR") {
                const client = getRazorpayClient();
                const captured = await client.payments.capture(razorpayPaymentId, order.totalAmount, "INR");
                if (captured && captured.status === "captured") {
                    await processRazorpayPaymentSuccess(order, captured, { isWebhook: true });
                }
            }
        }
        return;
    }

    if (eventType === "refund.processed" || eventType === "refund.failed") {
        const webhookRefundId = internalRefundId || receipt;
        if (!webhookRefundId) {
            throw new AppError("Webhook refund event missing internalRefundId/receipt", 400, "MISSING_REFUND_REFERENCE");
        }

        // 1. Check Order refund match
        const order = await Order.findOne({
            "paymentDetails.razorpayPaymentId": razorpayPaymentId,
            "paymentDetails.internalRefundId": webhookRefundId
        });

        if (order) {
            if (order.paymentDetails?.refundId && order.paymentDetails.refundId !== refundId) {
                return;
            }
            const expectedAmount = order.paymentDetails?.refundAmount ?? order.totalAmount;
            if (amount !== expectedAmount || currency !== "INR") {
                return;
            }

            if (eventType === "refund.processed") {
                await Order.findOneAndUpdate(
                    {
                        _id: order._id,
                        "paymentDetails.internalRefundId": webhookRefundId,
                        "paymentDetails.refundStatus": { $ne: "Processed" }
                    },
                    {
                        $set: {
                            "paymentDetails.refundId": refundId,
                            "paymentDetails.refundStatus": "Processed",
                            "paymentDetails.status": "refunded",
                            "paymentDetails.refundedAt": new Date(),
                            paymentStatus: "Refunded"
                        }
                    },
                    { returnDocument: "after" }
                );
            } else {
                await Order.findOneAndUpdate(
                    {
                        _id: order._id,
                        "paymentDetails.internalRefundId": webhookRefundId,
                        "paymentDetails.refundStatus": { $ne: "Processed" }
                    },
                    {
                        $set: {
                            "paymentDetails.refundId": refundId,
                            "paymentDetails.refundStatus": "Failed",
                            "paymentDetails.refundFailureReason": "Razorpay refund.failed webhook"
                        }
                    },
                    { returnDocument: "after" }
                );
            }
            return;
        }

        // 2. Check PaymentAnomaly refund match
        const anomaly = await PaymentAnomaly.findOne({
            razorpayPaymentId,
            internalRefundId: webhookRefundId
        });

        if (anomaly) {
            if (anomaly.refundId && anomaly.refundId !== refundId) {
                return;
            }
            if (amount !== anomaly.capturedAmount || currency !== anomaly.currency) {
                return;
            }

            if (eventType === "refund.processed") {
                await PaymentAnomaly.findOneAndUpdate(
                    {
                        _id: anomaly._id,
                        internalRefundId: webhookRefundId,
                        refundStatus: { $ne: "Processed" }
                    },
                    {
                        $set: {
                            refundId,
                            refundStatus: "Processed",
                            refundedAt: new Date()
                        }
                    },
                    { returnDocument: "after" }
                );
            } else {
                await PaymentAnomaly.findOneAndUpdate(
                    {
                        _id: anomaly._id,
                        internalRefundId: webhookRefundId,
                        refundStatus: { $ne: "Processed" }
                    },
                    {
                        $set: {
                            refundId,
                            refundStatus: "Failed",
                            refundFailureReason: "Razorpay refund.failed webhook"
                        }
                    },
                    { returnDocument: "after" }
                );
            }
        }
    }
};

module.exports = {
    selectivelyClearCart,
    validateAndMatchCapturedPayment,
    processRazorpayPaymentSuccess,
    processWebhookEventPayload
};
