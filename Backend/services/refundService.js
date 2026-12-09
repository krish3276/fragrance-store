const crypto = require("crypto");
const Order = require("../Models/order");
const Product = require("../Models/product");
const Coupon = require("../Models/coupon");
const CouponUsage = require("../Models/couponUsage");
const PaymentAnomaly = require("../Models/paymentAnomaly");
const AppError = require("../utils/AppError");
const { runInTransaction } = require("../utils/transaction");
const { createIdempotentRefund, fetchAllRefundsForPayment } = require("../utils/razorpayClient");

const MAX_ANOMALY_REFUND_ATTEMPTS = 5;
const STALE_INITIATED_MS = 2 * 60 * 1000;

/**
 * Restores variant stock and releases coupon reservation for an order inside an active session.
 * Caller MUST guarantee this is only invoked once after an atomic Order state transition succeeds.
 */
const restoreOrderReservations = async (order, session) => {
    if (!order) return;

    for (const item of order.items || []) {
        await Product.updateOne(
            { _id: item.product, "variants._id": item.variantId },
            { $inc: { "variants.$.stock": item.quantity } },
            { session }
        );
    }

    if (
        order.couponCode &&
        ["Reserved", "Used"].includes(order.couponReservationStatus)
    ) {
        const releasedOrder = await Order.findOneAndUpdate(
            {
                _id: order._id,
                couponCode: order.couponCode,
                couponReservationStatus: { $in: ["Reserved", "Used"] }
            },
            { $set: { couponReservationStatus: "Released" } },
            { session, returnDocument: "after" }
        );

        if (releasedOrder) {
            const coupon = await Coupon.findOneAndUpdate(
                { code: order.couponCode, usedCount: { $gt: 0 } },
                { $inc: { usedCount: -1 } },
                { session, returnDocument: "after" }
            );

            if (coupon) {
                await CouponUsage.updateOne(
                    { coupon: coupon._id, user: order.user, count: { $gt: 0 } },
                    { $inc: { count: -1 } },
                    { session }
                );
            }
        }
    }
};

/**
 * Maps a Razorpay refund API response monotonically onto an Order document.
 */
const applyOrderRefundResponse = async (orderId, internalRefundId, apiResult) => {
    if (!apiResult) return null;

    if (apiResult.ok && apiResult.data) {
        const refund = apiResult.data;

        if (refund.status === "processed") {
            return Order.findOneAndUpdate(
                {
                    _id: orderId,
                    "paymentDetails.internalRefundId": internalRefundId,
                    "paymentDetails.refundStatus": { $in: ["Initiated", "Failed"] }
                },
                {
                    $set: {
                        "paymentDetails.refundId": refund.id,
                        "paymentDetails.refundStatus": "Processed",
                        "paymentDetails.status": "refunded",
                        "paymentDetails.refundedAt": new Date(),
                        paymentStatus: "Refunded"
                    }
                },
                { returnDocument: "after" }
            );
        }

        if (refund.status === "pending") {
            return Order.findOneAndUpdate(
                {
                    _id: orderId,
                    "paymentDetails.internalRefundId": internalRefundId,
                    "paymentDetails.refundStatus": "Initiated"
                },
                { $set: { "paymentDetails.refundId": refund.id } },
                { returnDocument: "after" }
            );
        }

        if (refund.status === "failed") {
            const reason = refund.error_description || "Razorpay refund failed";
            console.error(`[ALERT] Order refund failed for orderId=${orderId} internalRefundId=${internalRefundId}: ${reason}`);
            return Order.findOneAndUpdate(
                {
                    _id: orderId,
                    "paymentDetails.internalRefundId": internalRefundId,
                    "paymentDetails.refundStatus": "Initiated"
                },
                {
                    $set: {
                        "paymentDetails.refundStatus": "Failed",
                        "paymentDetails.refundFailureReason": reason
                    }
                },
                { returnDocument: "after" }
            );
        }
    }

    // Definitive 400 validation/business rejection from Razorpay
    if (apiResult.httpStatus === 400) {
        const reason = apiResult.data?.error?.description || "Razorpay rejected refund request (400)";
        console.error(`[ALERT] Order refund rejected (400) for orderId=${orderId} internalRefundId=${internalRefundId}: ${reason}`);
        return Order.findOneAndUpdate(
            {
                _id: orderId,
                "paymentDetails.internalRefundId": internalRefundId,
                "paymentDetails.refundStatus": "Initiated"
            },
            {
                $set: {
                    "paymentDetails.refundStatus": "Failed",
                    "paymentDetails.refundFailureReason": reason
                }
            },
            { returnDocument: "after" }
        );
    }

    // 409 Conflict or 5xx: leave as "Initiated" for recovery retry with same internalRefundId
    return null;
};

/**
 * Atomically claims Pending -> Initiated for a cancelled paid order and executes the refund request.
 */
const processOrderRefund = async (orderId) => {
    const preRead = await Order.findById(orderId);
    if (
        !preRead ||
        preRead.orderStatus !== "Cancelled" ||
        preRead.paymentStatus !== "Paid" ||
        preRead.paymentDetails?.refundStatus !== "Pending" ||
        !preRead.paymentDetails?.razorpayPaymentId
    ) {
        return null;
    }

    const internalRefundId = crypto.randomUUID();
    const refundAmount = preRead.paymentDetails.refundAmount ?? preRead.totalAmount;
    const payload = {
        amount: refundAmount,
        receipt: internalRefundId,
        notes: {
            internalRefundId,
            orderNumber: preRead.orderNumber
        }
    };

    const claimed = await Order.findOneAndUpdate(
        {
            _id: orderId,
            orderStatus: "Cancelled",
            paymentStatus: "Paid",
            "paymentDetails.refundStatus": "Pending"
        },
        {
            $set: {
                "paymentDetails.refundStatus": "Initiated",
                "paymentDetails.internalRefundId": internalRefundId,
                "paymentDetails.refundRequestPayload": payload,
                "paymentDetails.refundInitiatedAt": new Date()
            }
        },
        { returnDocument: "after" }
    );

    if (!claimed) {
        return null;
    }

    try {
        const apiResult = await createIdempotentRefund(
            claimed.paymentDetails.razorpayPaymentId,
            payload,
            internalRefundId
        );
        return await applyOrderRefundResponse(orderId, internalRefundId, apiResult);
    } catch (error) {
        // Network timeout / abort: leave as "Initiated" so recovery retries with same internalRefundId
        console.warn(`[WARN] Order refund network uncertainty for orderId=${orderId}: ${error.message}`);
        return claimed;
    }
};

/**
 * Shared cancellation transaction for customer & admin cancellation.
 * Re-reads order inside session, pins both orderStatus & paymentStatus, and restores reservations once.
 */
const cancelOrderTransaction = async ({ orderId, userId = null, allowedStatuses, reason = "" }) => {
    const cancelledOrder = await runInTransaction(async (session) => {
        const currentOrder = await Order.findById(orderId).session(session);
        if (!currentOrder) {
            throw new AppError("Order not found", 404, "NOT_FOUND");
        }

        if (userId && !currentOrder.user.equals(userId)) {
            throw new AppError("Access denied for this order", 403, "FORBIDDEN");
        }

        if (!allowedStatuses.includes(currentOrder.orderStatus)) {
            throw new AppError(
                `Order cannot be cancelled from status '${currentOrder.orderStatus}'`,
                409,
                "INVALID_ORDER_STATUS"
            );
        }

        const isPaid = currentOrder.paymentStatus === "Paid";

        const updatedOrder = await Order.findOneAndUpdate(
            {
                _id: orderId,
                orderStatus: { $in: allowedStatuses },
                paymentStatus: currentOrder.paymentStatus
            },
            {
                $set: {
                    orderStatus: "Cancelled",
                    cancelledAt: new Date(),
                    cancellationReason: reason ? String(reason).trim() : "Cancelled",
                    ...(isPaid
                        ? {
                              "paymentDetails.refundStatus": "Pending",
                              "paymentDetails.refundAmount": currentOrder.totalAmount
                          }
                        : {
                              paymentStatus: "Failed"
                          })
                }
            },
            { session, returnDocument: "after" }
        );

        if (!updatedOrder) {
            throw new AppError(
                "Order state changed concurrently during cancellation. Please retry.",
                409,
                "CONCURRENT_ORDER_UPDATE"
            );
        }

        await restoreOrderReservations(updatedOrder, session);
        return updatedOrder;
    });

    if (
        cancelledOrder.paymentStatus === "Paid" &&
        cancelledOrder.paymentDetails?.refundStatus === "Pending"
    ) {
        await processOrderRefund(cancelledOrder._id).catch((err) => {
            console.warn(`[WARN] Post-cancel refund initiation deferred for orderId=${cancelledOrder._id}: ${err.message}`);
        });
        return Order.findById(cancelledOrder._id);
    }

    return cancelledOrder;
};

/**
 * Maps a Razorpay refund API response monotonically onto a PaymentAnomaly document.
 */
const applyAnomalyRefundResponse = async (anomalyId, internalRefundId, apiResult) => {
    if (!apiResult) return null;

    if (apiResult.ok && apiResult.data) {
        const refund = apiResult.data;

        if (refund.status === "processed") {
            return PaymentAnomaly.findOneAndUpdate(
                {
                    _id: anomalyId,
                    internalRefundId,
                    refundStatus: { $in: ["Initiated", "Failed"] }
                },
                {
                    $set: {
                        refundId: refund.id,
                        refundStatus: "Processed",
                        refundedAt: new Date()
                    }
                },
                { returnDocument: "after" }
            );
        }

        if (refund.status === "pending") {
            return PaymentAnomaly.findOneAndUpdate(
                {
                    _id: anomalyId,
                    internalRefundId,
                    refundStatus: "Initiated"
                },
                { $set: { refundId: refund.id } },
                { returnDocument: "after" }
            );
        }

        if (refund.status === "failed") {
            return PaymentAnomaly.findOneAndUpdate(
                {
                    _id: anomalyId,
                    internalRefundId,
                    refundStatus: "Initiated"
                },
                {
                    $set: {
                        refundStatus: "Failed",
                        refundFailureReason: refund.error_description || "Razorpay anomaly refund failed"
                    }
                },
                { returnDocument: "after" }
            );
        }
    }

    if (apiResult.httpStatus === 400) {
        return PaymentAnomaly.findOneAndUpdate(
            {
                _id: anomalyId,
                internalRefundId,
                refundStatus: "Initiated"
            },
            {
                $set: {
                    refundStatus: "Failed",
                    refundFailureReason: apiResult.data?.error?.description || "Razorpay rejected anomaly refund (400)"
                }
            },
            { returnDocument: "after" }
        );
    }

    return null;
};

/**
 * Processes a PaymentAnomaly refund from Pending -> Initiated -> Processed/Failed.
 */
const processAnomalyRefund = async (anomalyMongoId) => {
    const anomaly = await PaymentAnomaly.findById(anomalyMongoId);
    if (!anomaly || anomaly.refundStatus !== "Pending") {
        return null;
    }

    const internalRefundId = crypto.randomUUID();
    const payload = {
        amount: anomaly.capturedAmount,
        receipt: internalRefundId,
        notes: {
            internalRefundId,
            anomalyId: anomaly.anomalyId
        }
    };

    const claimed = await PaymentAnomaly.findOneAndUpdate(
        { _id: anomalyMongoId, refundStatus: "Pending" },
        {
            $set: {
                refundStatus: "Initiated",
                internalRefundId,
                refundRequestPayload: payload,
                refundInitiatedAt: new Date()
            },
            $inc: { attempts: 1 }
        },
        { returnDocument: "after" }
    );

    if (!claimed) return null;

    try {
        const apiResult = await createIdempotentRefund(claimed.razorpayPaymentId, payload, internalRefundId);
        return await applyAnomalyRefundResponse(claimed._id, internalRefundId, apiResult);
    } catch (error) {
        console.warn(`[WARN] Anomaly refund network uncertainty for anomalyId=${claimed.anomalyId}: ${error.message}`);
        return claimed;
    }
};

/**
 * Atomically upserts a PaymentAnomaly keyed by unique razorpayPaymentId and triggers its refund.
 */
const upsertAndTriggerAnomalyRefund = async ({
    type,
    orderId = undefined,
    orderNumber = undefined,
    razorpayOrderId = undefined,
    razorpayPaymentId,
    expectedAmount = undefined,
    capturedAmount,
    currency,
    reason
}) => {
    let anomaly = null;
    try {
        anomaly = await PaymentAnomaly.findOneAndUpdate(
            { razorpayPaymentId },
            {
                $setOnInsert: {
                    anomalyId: crypto.randomUUID(),
                    type,
                    orderId,
                    orderNumber,
                    razorpayOrderId,
                    razorpayPaymentId,
                    expectedAmount,
                    capturedAmount,
                    currency: String(currency || "INR").toUpperCase(),
                    reason,
                    refundStatus: "Pending",
                    attempts: 0
                }
            },
            { upsert: true, returnDocument: "after" }
        );
    } catch (error) {
        if (error.code === 11000) {
            anomaly = await PaymentAnomaly.findOne({ razorpayPaymentId });
        } else {
            throw error;
        }
    }

    if (anomaly && anomaly.refundStatus === "Pending") {
        await processAnomalyRefund(anomaly._id).catch((err) => {
            console.warn(`[WARN] Anomaly refund deferred for ${anomaly.anomalyId}: ${err.message}`);
        });
    }

    return anomaly;
};

/**
 * Reconciles Pending & stale Initiated order refunds via Razorpay fetchMultipleRefund.
 */
const reconcilePendingOrderRefunds = async () => {
    const staleBefore = new Date(Date.now() - STALE_INITIATED_MS);

    const pendingOrders = await Order.find({
        orderStatus: "Cancelled",
        paymentStatus: "Paid",
        "paymentDetails.refundStatus": "Pending"
    }).limit(20);

    for (const order of pendingOrders) {
        await processOrderRefund(order._id).catch(() => {});
    }

    const staleOrders = await Order.find({
        orderStatus: "Cancelled",
        paymentStatus: "Paid",
        "paymentDetails.refundStatus": "Initiated",
        "paymentDetails.refundInitiatedAt": { $lte: staleBefore }
    }).limit(20);

    for (const order of staleOrders) {
        try {
            const internalRefundId = order.paymentDetails?.internalRefundId;
            const paymentId = order.paymentDetails?.razorpayPaymentId;
            if (!internalRefundId || !paymentId) continue;

            const refunds = await fetchAllRefundsForPayment(paymentId);
            const matched = refunds.find(
                (r) => (r.notes?.internalRefundId || r.receipt) === internalRefundId
            );

            if (matched) {
                await applyOrderRefundResponse(order._id, internalRefundId, {
                    ok: true,
                    httpStatus: 200,
                    data: matched
                });
            } else if (order.paymentDetails?.refundRequestPayload) {
                const retryRes = await createIdempotentRefund(
                    paymentId,
                    order.paymentDetails.refundRequestPayload,
                    internalRefundId
                );
                await applyOrderRefundResponse(order._id, internalRefundId, retryRes);
            }
        } catch (err) {
            console.warn(`[WARN] Order refund recovery skipped for ${order._id}: ${err.message}`);
        }
    }
};

/**
 * Reconciles Pending, stale Initiated, and bounded Failed PaymentAnomaly refunds.
 */
const reconcilePendingAnomalyRefunds = async () => {
    const staleBefore = new Date(Date.now() - STALE_INITIATED_MS);

    const pendingAnomalies = await PaymentAnomaly.find({ refundStatus: "Pending" }).limit(20);
    for (const anomaly of pendingAnomalies) {
        await processAnomalyRefund(anomaly._id).catch(() => {});
    }

    const staleAnomalies = await PaymentAnomaly.find({
        refundStatus: "Initiated",
        refundInitiatedAt: { $lte: staleBefore }
    }).limit(20);

    for (const anomaly of staleAnomalies) {
        try {
            if (!anomaly.internalRefundId) continue;
            const refunds = await fetchAllRefundsForPayment(anomaly.razorpayPaymentId);
            const matched = refunds.find(
                (r) => (r.notes?.internalRefundId || r.receipt) === anomaly.internalRefundId
            );

            if (matched) {
                await applyAnomalyRefundResponse(anomaly._id, anomaly.internalRefundId, {
                    ok: true,
                    httpStatus: 200,
                    data: matched
                });
            } else if (anomaly.refundRequestPayload) {
                const retryRes = await createIdempotentRefund(
                    anomaly.razorpayPaymentId,
                    anomaly.refundRequestPayload,
                    anomaly.internalRefundId
                );
                await applyAnomalyRefundResponse(anomaly._id, anomaly.internalRefundId, retryRes);
            }
        } catch (err) {
            console.warn(`[WARN] Stale anomaly recovery skipped for ${anomaly.anomalyId}: ${err.message}`);
        }
    }

    const failedAnomalies = await PaymentAnomaly.find({
        refundStatus: "Failed",
        attempts: { $lt: MAX_ANOMALY_REFUND_ATTEMPTS }
    }).limit(20);

    for (const anomaly of failedAnomalies) {
        try {
            // Failed is only entered after definitive rejection, so generate a fresh internalRefundId
            const newInternalRefundId = crypto.randomUUID();
            const newPayload = {
                amount: anomaly.capturedAmount,
                receipt: newInternalRefundId,
                notes: {
                    internalRefundId: newInternalRefundId,
                    anomalyId: anomaly.anomalyId
                }
            };

            const claimed = await PaymentAnomaly.findOneAndUpdate(
                {
                    _id: anomaly._id,
                    refundStatus: "Failed",
                    attempts: { $lt: MAX_ANOMALY_REFUND_ATTEMPTS }
                },
                {
                    $set: {
                        refundStatus: "Initiated",
                        internalRefundId: newInternalRefundId,
                        refundRequestPayload: newPayload,
                        refundInitiatedAt: new Date()
                    },
                    $unset: { refundFailureReason: 1 },
                    $inc: { attempts: 1 }
                },
                { returnDocument: "after" }
            );

            if (!claimed) continue;

            const retryRes = await createIdempotentRefund(
                claimed.razorpayPaymentId,
                newPayload,
                newInternalRefundId
            );
            await applyAnomalyRefundResponse(claimed._id, newInternalRefundId, retryRes);
        } catch (err) {
            console.warn(`[WARN] Failed anomaly retry error for ${anomaly.anomalyId}: ${err.message}`);
        }
    }
};

module.exports = {
    restoreOrderReservations,
    cancelOrderTransaction,
    processOrderRefund,
    applyOrderRefundResponse,
    applyAnomalyRefundResponse,
    upsertAndTriggerAnomalyRefund,
    reconcilePendingOrderRefunds,
    reconcilePendingAnomalyRefunds
};
