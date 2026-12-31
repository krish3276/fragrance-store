const mongoose = require("mongoose");

const stockAlertSchema = new mongoose.Schema(
    {
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true
        },
        variantId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },
        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true
        },
        status: {
            type: String,
            enum: ["pending", "processing", "notified"],
            default: "pending"
        },
        notifiedAt: {
            type: Date,
            default: null
        }
    },
    {
        collection: "stock_alerts",
        timestamps: true
    }
);

stockAlertSchema.index({ product: 1, variantId: 1, email: 1 }, { unique: true });
stockAlertSchema.index({ product: 1, variantId: 1, status: 1 });

const StockAlert = mongoose.model("StockAlert", stockAlertSchema);

module.exports = StockAlert;
