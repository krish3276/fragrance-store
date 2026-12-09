const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema(
    {
        code: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true
        },
        discountType: {
            type: String,
            enum: ["percentage", "fixed"],
            required: true
        },
        discountValue: {
            type: Number,
            required: true,
            min: 0
        },
        minimumOrderAmount: {
            type: Number,
            default: 0,
            min: 0
        },
        maxDiscount: {
            type: Number,
            default: null,
            min: 0
        },
        usageLimit: {
            type: Number,
            default: null,
            min: 1
        },
        usedCount: {
            type: Number,
            default: 0,
            min: 0
        },
        perUserLimit: {
            type: Number,
            default: 1,
            min: 1
        },
        startDate: {
            type: Date,
            required: true
        },
        expiryDate: {
            type: Date,
            required: true,
            validate: {
                validator: function (value) {
                    return !this.startDate || value > this.startDate;
                },
                message: "expiryDate must be after startDate"
            }
        },
        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        collection: "coupons",
        timestamps: true
    }
);

const Coupon = mongoose.model("Coupon", couponSchema);

module.exports = Coupon;
