const mongoose = require("mongoose");

const variantSchema = new mongoose.Schema(
    {
        size: {
            type: String,
            required: true,
            trim: true
        },
        sku: {
            type: String,
            required: true,
            trim: true,
            uppercase: true
        },
        price: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "Price must be an integer in paise"
            }
        },
        stock: {
            type: Number,
            required: true,
            min: 0,
            default: 0
        }
    },
    { _id: true }
);

const productSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        slug: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        description: {
            type: String,
            required: true,
            trim: true
        },
        category: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Category",
            required: true
        },
        collections: {
            type: [
                {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "Collection"
                }
            ],
            default: []
        },
        gender: {
            type: String,
            enum: ["Men", "Women", "Unisex"],
            required: true
        },
        fragranceFamily: {
            type: String,
            required: true,
            trim: true
        },
        topNotes: {
            type: [String],
            default: []
        },
        middleNotes: {
            type: [String],
            default: []
        },
        baseNotes: {
            type: [String],
            default: []
        },
        images: {
            type: [String],
            default: []
        },
        variants: {
            type: [variantSchema],
            validate: [
                {
                    validator: (arr) => Array.isArray(arr) && arr.length > 0,
                    message: "Product must have at least one variant"
                },
                {
                    validator: (arr) => {
                        const skus = arr.map((v) => v.sku?.toUpperCase());
                        return new Set(skus).size === skus.length;
                    },
                    message: "Variant SKUs must be unique within a product"
                }
            ]
        },
        isFeatured: {
            type: Boolean,
            default: false
        },
        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        collection: "products",
        timestamps: true
    }
);

productSchema.index({ category: 1, isActive: 1 });
productSchema.index({ name: 1 });
productSchema.index({ "variants.sku": 1 }, { unique: true });
productSchema.index({ gender: 1, fragranceFamily: 1, isActive: 1 });
productSchema.index({ isFeatured: 1, isActive: 1 });
productSchema.index({ name: "text", description: "text" });

const Product = mongoose.model("Product", productSchema);

module.exports = Product;
