const mongoose = require("mongoose");

const paymentAnomalySchema = new mongoose.Schema(
    {
        anomalyId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        type: {
            type: String,
            enum: ["AMOUNT_OR_CURRENCY_MISMATCH", "DUPLICATE_CAPTURE", "UNMATCHED_ORDER"],
            required: true
        },
        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order"
        },
        orderNumber: {
            type: String,
            trim: true
        },
        razorpayOrderId: {
            type: String,
            trim: true
        },
        razorpayPaymentId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        expectedAmount: {
            type: Number,
            min: 0,
            validate: {
                validator: (val) => val == null || Number.isSafeInteger(val),
                message: "expectedAmount must be a safe integer in paise"
            }
        },
        capturedAmount: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isSafeInteger,
                message: "capturedAmount must be a safe integer"
            }
        },
        currency: {
            type: String,
            required: true,
            trim: true,
            uppercase: true
        },
        reason: {
            type: String,
            trim: true
        },
        internalRefundId: {
            type: String,
            trim: true
        },
        refundRequestPayload: {
            type: mongoose.Schema.Types.Mixed
        },
        refundId: {
            type: String,
            trim: true
        },
        refundStatus: {
            type: String,
            enum: ["Pending", "Initiated", "Processed", "Failed"],
            default: "Pending"
        },
        attempts: {
            type: Number,
            default: 0,
            min: 0
        },
        refundInitiatedAt: {
            type: Date
        },
        refundedAt: {
            type: Date
        },
        refundFailureReason: {
            type: String,
            trim: true
        }
    },
    {
        collection: "payment_anomalies",
        timestamps: true
    }
);

paymentAnomalySchema.index({ refundStatus: 1, refundInitiatedAt: 1 });

const PaymentAnomaly = mongoose.model("PaymentAnomaly", paymentAnomalySchema);

module.exports = PaymentAnomaly;
