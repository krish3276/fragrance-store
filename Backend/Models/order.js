const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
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
        productName: {
            type: String,
            required: true,
            trim: true
        },
        size: {
            type: String,
            required: true,
            trim: true
        },
        sku: {
            type: String,
            trim: true
        },
        image: {
            type: String,
            trim: true
        },
        unitPrice: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "unitPrice must be an integer in paise"
            }
        },
        quantity: {
            type: Number,
            required: true,
            min: 1
        },
        totalPrice: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "totalPrice must be an integer in paise"
            }
        }
    },
    { _id: true }
);

const shippingAddressSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true
        },
        phone: {
            type: String,
            required: true,
            trim: true
        },
        addressLine1: {
            type: String,
            required: true,
            trim: true
        },
        addressLine2: {
            type: String,
            trim: true
        },
        city: {
            type: String,
            required: true,
            trim: true
        },
        state: {
            type: String,
            required: true,
            trim: true
        },
        postalCode: {
            type: String,
            required: true,
            trim: true
        },
        country: {
            type: String,
            default: "India",
            trim: true
        }
    },
    { _id: false }
);

const paymentDetailsSchema = new mongoose.Schema(
    {
        provider: {
            type: String,
            trim: true
        },
        razorpayOrderId: {
            type: String,
            trim: true
        },
        razorpayPaymentId: {
            type: String,
            trim: true
        },
        razorpaySignature: {
            type: String,
            trim: true,
            select: false
        },
        status: {
            type: String,
            trim: true
        },
        paidAt: {
            type: Date
        },
        orderCreationStatus: {
            type: String,
            enum: ["NotCreated", "Creating", "Created"],
            default: "NotCreated"
        },
        creationAttemptId: {
            type: String,
            trim: true,
            select: false
        },
        orderCreationStartedAt: {
            type: Date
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
        refundAmount: {
            type: Number,
            min: 0,
            validate: {
                validator: (val) => val == null || Number.isSafeInteger(val),
                message: "refundAmount must be a safe integer in paise"
            }
        },
        refundStatus: {
            type: String,
            enum: ["None", "Pending", "Initiated", "Processed", "Failed"],
            default: "None"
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
    { _id: false }
);

const orderSchema = new mongoose.Schema(
    {
        orderNumber: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        items: {
            type: [orderItemSchema],
            validate: {
                validator: (arr) => Array.isArray(arr) && arr.length > 0,
                message: "Order must contain at least one item"
            }
        },
        shippingAddress: {
            type: shippingAddressSchema,
            required: true
        },
        subtotal: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "subtotal must be an integer in paise"
            }
        },
        discount: {
            type: Number,
            default: 0,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "discount must be an integer in paise"
            }
        },
        couponCode: {
            type: String,
            trim: true,
            uppercase: true
        },
        shippingCharge: {
            type: Number,
            default: 0,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "shippingCharge must be an integer in paise"
            }
        },
        totalAmount: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "totalAmount must be an integer in paise"
            }
        },
        paymentMethod: {
            type: String,
            enum: ["Razorpay", "COD"],
            required: true
        },
        paymentStatus: {
            type: String,
            enum: ["Pending", "Paid", "Failed", "Refunded"],
            default: "Pending"
        },
        paymentDetails: {
            type: paymentDetailsSchema,
            default: {}
        },
        orderStatus: {
            type: String,
            enum: [
                "Pending",
                "Confirmed",
                "Processing",
                "Shipped",
                "Delivered",
                "Cancelled"
            ],
            default: "Pending"
        },
        paymentExpiresAt: {
            type: Date
        },
        couponReservationStatus: {
            type: String,
            enum: ["None", "Reserved", "Used", "Released"],
            default: "None"
        },
        cancellationReason: {
            type: String,
            trim: true
        },
        cancelledAt: {
            type: Date
        }
    },
    {
        collection: "orders",
        timestamps: true
    }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index(
    { user: 1 },
    {
        unique: true,
        partialFilterExpression: {
            paymentMethod: "Razorpay",
            orderStatus: "Pending",
            paymentStatus: "Pending"
        }
    }
);
orderSchema.index({ "paymentDetails.razorpayOrderId": 1 }, { sparse: true });
orderSchema.index({ paymentMethod: 1, orderStatus: 1, paymentStatus: 1, paymentExpiresAt: 1 });

const Order = mongoose.model("Order", orderSchema);

module.exports = Order;
