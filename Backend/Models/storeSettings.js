const mongoose = require("mongoose");

const storeSettingsSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            default: "global"
        },
        defaultShippingCharge: {
            type: Number,
            default: 4900,
            min: 0,
            validate: {
                validator: Number.isSafeInteger,
                message: "defaultShippingCharge must be a safe integer in paise"
            }
        },
        freeShippingThreshold: {
            type: Number,
            default: 99900,
            min: 0,
            validate: {
                validator: Number.isSafeInteger,
                message: "freeShippingThreshold must be a safe integer in paise"
            }
        },
        codEnabled: {
            type: Boolean,
            default: true
        },
        storeName: {
            type: String,
            trim: true,
            default: "Fragrance Store"
        },
        supportEmail: {
            type: String,
            trim: true,
            lowercase: true,
            default: ""
        },
        supportPhone: {
            type: String,
            trim: true,
            default: ""
        },
        storeAddress: {
            type: String,
            trim: true,
            default: ""
        }
    },
    {
        collection: "store_settings",
        timestamps: true
    }
);

const StoreSettings = mongoose.model("StoreSettings", storeSettingsSchema);

module.exports = StoreSettings;
