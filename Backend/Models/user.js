const mongoose = require("mongoose");

const addressSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            trim: true
        },
        phone: {
            type: String,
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
        },
        label: {
            type: String,
            enum: ["Home", "Work", "Other"],
            default: "Home"
        },
        isDefault: {
            type: Boolean,
            default: false
        }
    },
    { _id: true }
);

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        password: {
            type: String,
            required: true,
            minlength: 6,
            select: false
        },
        phone: {
            type: String,
            trim: true
        },
        role: {
            type: String,
            enum: ["customer", "admin"],
            default: "customer"
        },
        addresses: {
            type: [addressSchema],
            default: []
        },
        isActive: {
            type: Boolean,
            default: true
        },
        tokenVersion: {
            type: Number,
            default: 0
        },
        resetPasswordToken: {
            type: String,
            select: false
        },
        resetPasswordExpires: {
            type: Date,
            select: false
        }
    },
    {
        collection: "users",
        timestamps: true
    }
);

const User = mongoose.model("User", userSchema);

module.exports = User;