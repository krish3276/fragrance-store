const crypto = require("crypto");
const mongoose = require("mongoose");
const Order = require("../Models/order");
const WebhookEvent = require("../Models/webhookEvent");
const { runInTransaction } = require("../utils/transaction");
const {
    restoreOrderReservations,
    reconcilePendingOrderRefunds,
    reconcilePendingAnomalyRefunds
} = require("../services/refundService");
const { processWebhookEventPayload } = require("../services/paymentService");

const WEBHOOK_MAX_ATTEMPTS = 5;
const WEBHOOK_BACKOFF_MS = [
    30 * 1000,
    2 * 60 * 1000,
    10 * 60 * 1000,
    30 * 60 * 1000
];
const STALE_PROCESSING_MS = 2 * 60 * 1000;
const WEBHOOK_TTL_MS = 30 * 24 * 60 * 60 * 1000;

let isWebhookLoopRunning = false;
let isExpiryRunning = false;
let isRefundRecoveryRunning = false;
let isStopped = false;

const isDatabaseReady = () => mongoose.connection.readyState === 1;

/**
 * Cancels expired pending Razorpay orders and restores stock & coupon reservations once.
 */
const runExpiryJob = async () => {
    if (isStopped || !isDatabaseReady() || isExpiryRunning) return;
    isExpiryRunning = true;

    try {
        const expiredCandidates = await Order.find({
            paymentMethod: "Razorpay",
            paymentStatus: "Pending",
            orderStatus: "Pending",
            $expr: { $lte: ["$paymentExpiresAt", "$$NOW"] }
        })
            .select("_id")
            .limit(25);

        for (const candidate of expiredCandidates) {
            await runInTransaction(async (session) => {
                const cancelled = await Order.findOneAndUpdate(
                    {
                        _id: candidate._id,
                        orderStatus: "Pending",
                        paymentStatus: "Pending",
                        $expr: { $lte: ["$paymentExpiresAt", "$$NOW"] }
                    },
                    {
                        $set: {
                            orderStatus: "Cancelled",
                            paymentStatus: "Failed",
                            cancelledAt: new Date(),
                            cancellationReason: "Payment expired"
                        }
                    },
                    { session, returnDocument: "after" }
                );

                if (cancelled) {
                    await restoreOrderReservations(cancelled, session);
                }
            }).catch((err) => {
                console.warn(`[WARN] Expiry job error for order ${candidate._id}: ${err.message}`);
            });
        }
    } finally {
        isExpiryRunning = false;
    }
};

/**
 * Processes durable WebhookEvent queue with processingAttemptId lease fencing & stale-exhaustion sweep.
 */
const runWebhookWorker = async () => {
    if (isStopped || !isDatabaseReady() || isWebhookLoopRunning) return;
    isWebhookLoopRunning = true;

    try {
        const now = new Date();
        const staleThreshold = new Date(now.getTime() - STALE_PROCESSING_MS);

        // 1. Stale Exhausted Sweep: stale Processing events that already hit maxAttempts -> Exhausted
        const staleExhaustedRes = await WebhookEvent.updateMany(
            {
                status: "Processing",
                processingStartedAt: { $lte: staleThreshold },
                attempts: { $gte: WEBHOOK_MAX_ATTEMPTS }
            },
            {
                $set: {
                    status: "Exhausted",
                    exhaustedAt: now,
                    lastError: "Worker lease expired at maxAttempts"
                },
                $unset: { processingAttemptId: 1 }
            }
        );

        if (staleExhaustedRes.modifiedCount > 0) {
            console.error(
                `[ALERT] Transitioned ${staleExhaustedRes.modifiedCount} stale WebhookEvent(s) to Exhausted`
            );
        }

        // 2. Claim and process eligible events one by one using unique processingAttemptId
        for (let i = 0; i < 10; i += 1) {
            const loopNow = new Date();
            const loopStale = new Date(loopNow.getTime() - STALE_PROCESSING_MS);
            const processingAttemptId = crypto.randomUUID();

            const claimed = await WebhookEvent.findOneAndUpdate(
                {
                    $or: [
                        { status: "Received", nextAttemptAt: { $lte: loopNow } },
                        { status: "Failed", nextAttemptAt: { $lte: loopNow } },
                        { status: "Processing", processingStartedAt: { $lte: loopStale } }
                    ],
                    attempts: { $lt: WEBHOOK_MAX_ATTEMPTS }
                },
                {
                    $set: {
                        status: "Processing",
                        processingAttemptId,
                        processingStartedAt: loopNow
                    },
                    $inc: { attempts: 1 }
                },
                { sort: { nextAttemptAt: 1, createdAt: 1 }, returnDocument: "after" }
            );

            if (!claimed) break;

            try {
                await processWebhookEventPayload(claimed.normalizedPayload);

                await WebhookEvent.findOneAndUpdate(
                    {
                        _id: claimed._id,
                        status: "Processing",
                        processingAttemptId
                    },
                    {
                        $set: {
                            status: "Processed",
                            processedAt: new Date(),
                            expiresAt: new Date(Date.now() + WEBHOOK_TTL_MS)
                        },
                        $unset: { processingAttemptId: 1 }
                    }
                );
            } catch (error) {
                const errMsg = error?.message || "Unknown webhook processing error";
                const isExhausted = claimed.attempts >= WEBHOOK_MAX_ATTEMPTS;

                if (isExhausted) {
                    const updated = await WebhookEvent.findOneAndUpdate(
                        {
                            _id: claimed._id,
                            status: "Processing",
                            processingAttemptId
                        },
                        {
                            $set: {
                                status: "Exhausted",
                                exhaustedAt: new Date(),
                                lastError: errMsg
                            },
                            $unset: { processingAttemptId: 1 }
                        },
                        { returnDocument: "after" }
                    );
                    if (updated) {
                        console.error(
                            `[ALERT] WebhookEvent exhausted eventId=${claimed.eventId} eventType=${claimed.eventType} error=${errMsg}`
                        );
                    }
                } else {
                    const backoffMs = WEBHOOK_BACKOFF_MS[claimed.attempts - 1] || 30 * 60 * 1000;
                    await WebhookEvent.findOneAndUpdate(
                        {
                            _id: claimed._id,
                            status: "Processing",
                            processingAttemptId
                        },
                        {
                            $set: {
                                status: "Failed",
                                lastError: errMsg,
                                nextAttemptAt: new Date(Date.now() + backoffMs)
                            },
                            $unset: { processingAttemptId: 1 }
                        }
                    );
                }
            }
        }
    } finally {
        isWebhookLoopRunning = false;
    }
};

/**
 * Runs periodic refund & anomaly reconciliation.
 */
const runRefundRecoveryJob = async () => {
    if (isStopped || !isDatabaseReady() || isRefundRecoveryRunning) return;
    isRefundRecoveryRunning = true;

    try {
        await reconcilePendingOrderRefunds();
        await reconcilePendingAnomalyRefunds();
    } finally {
        isRefundRecoveryRunning = false;
    }
};

const nudgeWebhookWorker = () => {
    runWebhookWorker().catch((err) => {
        console.warn(`[WARN] Webhook worker nudge failed: ${err.message}`);
    });
};

let timers = [];

/**
 * Starts startup + periodic background workers (called after DB connection is ready).
 */
const startBackgroundWorkers = () => {
    if (timers.length > 0) return;
    isStopped = false;

    // Startup sweep
    setImmediate(() => {
        runWebhookWorker().catch(() => {});
        runExpiryJob().catch(() => {});
        runRefundRecoveryJob().catch(() => {});
    });

    const webhookTimer = setInterval(() => runWebhookWorker().catch(() => {}), 15 * 1000);
    const expiryTimer = setInterval(() => runExpiryJob().catch(() => {}), 2 * 60 * 1000);
    const refundTimer = setInterval(() => runRefundRecoveryJob().catch(() => {}), 2 * 60 * 1000);

    webhookTimer.unref();
    expiryTimer.unref();
    refundTimer.unref();

    timers = [webhookTimer, expiryTimer, refundTimer];
};

const stopBackgroundWorkers = () => {
    isStopped = true;
    for (const timer of timers) {
        clearInterval(timer);
    }
    timers = [];
};

module.exports = {
    startBackgroundWorkers,
    stopBackgroundWorkers,
    nudgeWebhookWorker,
    runExpiryJob,
    runWebhookWorker,
    runRefundRecoveryJob
};
