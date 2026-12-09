const mongoose = require("mongoose");

const webhookEventSchema = new mongoose.Schema(
    {
        eventId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        eventType: {
            type: String,
            required: true,
            trim: true
        },
        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order"
        },
        normalizedPayload: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },
        status: {
            type: String,
            enum: ["Received", "Processing", "Processed", "Failed", "Exhausted"],
            default: "Received"
        },
        processingAttemptId: {
            type: String,
            trim: true
        },
        processingStartedAt: {
            type: Date
        },
        nextAttemptAt: {
            type: Date
        },
        processedAt: {
            type: Date
        },
        exhaustedAt: {
            type: Date
        },
        expiresAt: {
            type: Date
        },
        attempts: {
            type: Number,
            default: 0,
            min: 0
        },
        lastError: {
            type: String,
            trim: true
        }
    },
    {
        collection: "webhook_events",
        timestamps: true
    }
);

webhookEventSchema.index({ status: 1, nextAttemptAt: 1 });
webhookEventSchema.index({ status: 1, processingStartedAt: 1 });
webhookEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const WebhookEvent = mongoose.model("WebhookEvent", webhookEventSchema);

module.exports = WebhookEvent;
