const mongoose = require("mongoose");
const { v2: cloudinary } = require("cloudinary");
const Product = require("../Models/product");
const Category = require("../Models/category");
const Collection = require("../Models/collection");
const Review = require("../Models/review");
const StockAlert = require("../Models/stockAlert");
const AppError = require("../utils/AppError");
const { getFrontendUrl } = require("../config/env");
const { sanitizeMediaUrlArray } = require("../utils/mediaValidation");
const { sendSuccess } = require("../utils/apiResponse");
const { sendEmail, validateEmailWithMx } = require("../utils/email");
const {
    parsePagination,
    buildMeta,
    resolveSort,
    escapeRegex,
    parseSingleString,
    parseEnumParam,
    parseBooleanParam
} = require("../utils/pagination");

const PRODUCT_SORT_MAP = {
    newest: { createdAt: -1 },
    price_asc: { "variants.price": 1, createdAt: -1 },
    price_desc: { "variants.price": -1, createdAt: -1 },
    name_asc: { name: 1 }
};

const UPLOAD_FOLDER_MAP = {
    product: "fragrance-store/products",
    category: "fragrance-store/categories",
    collection: "fragrance-store/collections",
    banner: "fragrance-store/banners"
};

const validateNonNegativeSafeInt = (value, fieldName) => {
    if (!Number.isSafeInteger(value) || value < 0) {
        throw new AppError(
            `${fieldName} must be a non-negative safe integer`,
            400,
            "VALIDATION_ERROR",
            [{ field: fieldName, message: `${fieldName} must be a non-negative safe integer` }]
        );
    }
};

/**
 * GET /api/products
 * Public listing with search, filters, $elemMatch multi-variant price range, sort, and pagination.
 */
const listProducts = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const sort = resolveSort(req.query.sort, PRODUCT_SORT_MAP, "newest");

        const filter = { isActive: true };

        const searchStr = parseSingleString(req.query.search, "search");
        if (searchStr) {
            const regex = new RegExp(escapeRegex(searchStr), "i");
            filter.$or = [{ name: regex }, { description: regex }, { fragranceFamily: regex }];
        }

        if (req.query.category) {
            const rawCategory = String(req.query.category).trim();
            if (mongoose.Types.ObjectId.isValid(rawCategory)) {
                filter.category = rawCategory;
            } else {
                const catDoc = await Category.findOne({
                    slug: rawCategory.toLowerCase(),
                    isActive: true
                }).select("_id");
                if (!catDoc) {
                    return sendSuccess(res, {
                        statusCode: 200,
                        message: "Products fetched successfully",
                        data: { products: [] },
                        meta: buildMeta(page, limit, 0)
                    });
                }
                filter.category = catDoc._id;
            }
        }

        if (req.query.collection) {
            const rawCollection = String(req.query.collection).trim();
            if (mongoose.Types.ObjectId.isValid(rawCollection)) {
                filter.collections = rawCollection;
            } else {
                const colDoc = await Collection.findOne({
                    slug: rawCollection.toLowerCase(),
                    isActive: true
                }).select("_id");
                if (!colDoc) {
                    return sendSuccess(res, {
                        statusCode: 200,
                        message: "Products fetched successfully",
                        data: { products: [] },
                        meta: buildMeta(page, limit, 0)
                    });
                }
                filter.collections = colDoc._id;
            }
        }

        if (req.query.gender !== undefined && req.query.gender !== "") {
            filter.gender = parseEnumParam(req.query.gender, ["Men", "Women", "Unisex"], "gender");
        }

        const familyStr = parseSingleString(req.query.fragranceFamily, "fragranceFamily");
        if (familyStr) {
            filter.fragranceFamily = new RegExp(`^${escapeRegex(familyStr)}$`, "i");
        }

        if (req.query.isFeatured !== undefined && req.query.isFeatured !== "") {
            filter.isFeatured = parseBooleanParam(req.query.isFeatured, "isFeatured");
        }

        if (req.query.minPrice !== undefined || req.query.maxPrice !== undefined) {
            const priceQuery = {};
            if (req.query.minPrice !== undefined) {
                const minPrice = Number(req.query.minPrice);
                validateNonNegativeSafeInt(minPrice, "minPrice");
                priceQuery.$gte = minPrice;
            }
            if (req.query.maxPrice !== undefined) {
                const maxPrice = Number(req.query.maxPrice);
                validateNonNegativeSafeInt(maxPrice, "maxPrice");
                priceQuery.$lte = maxPrice;
            }
            if (priceQuery.$gte !== undefined && priceQuery.$lte !== undefined && priceQuery.$gte > priceQuery.$lte) {
                throw new AppError("minPrice cannot exceed maxPrice", 400, "VALIDATION_ERROR");
            }
            filter.variants = { $elemMatch: { price: priceQuery } };
        }

        const isPriceSort = req.query.sort === "price_asc" || req.query.sort === "price_desc";
        let products;
        let total;

        if (isPriceSort) {
            const aggFilter = { ...filter };
            if (typeof aggFilter.category === "string") {
                aggFilter.category = new mongoose.Types.ObjectId(aggFilter.category);
            }
            if (typeof aggFilter.collections === "string") {
                aggFilter.collections = new mongoose.Types.ObjectId(aggFilter.collections);
            }

            const sortDirection = req.query.sort === "price_asc" ? 1 : -1;
            const [aggregated, count] = await Promise.all([
                Product.aggregate([
                    { $match: aggFilter },
                    {
                        $addFields: {
                            minVariantPrice: { $min: "$variants.price" }
                        }
                    },
                    { $sort: { minVariantPrice: sortDirection, createdAt: -1 } },
                    { $skip: skip },
                    { $limit: limit }
                ]),
                Product.countDocuments(filter)
            ]);

            products = await Product.populate(aggregated, [
                { path: "category", select: "name slug" },
                { path: "collections", select: "name slug" }
            ]);
            total = count;
        } else {
            const [docs, count] = await Promise.all([
                Product.find(filter)
                    .populate("category", "name slug")
                    .populate("collections", "name slug")
                    .sort(sort)
                    .skip(skip)
                    .limit(limit),
                Product.countDocuments(filter)
            ]);
            products = docs;
            total = count;
        }

        if (products.length > 0) {
            const productIds = products.map((p) => p._id);
            const reviewStats = await Review.aggregate([
                { $match: { product: { $in: productIds }, isApproved: true } },
                {
                    $group: {
                        _id: "$product",
                        avgRating: { $avg: "$rating" },
                        totalReviews: { $sum: 1 }
                    }
                }
            ]);

            const statsMap = new Map(
                reviewStats.map((stat) => [
                    String(stat._id),
                    {
                        avgRating: Number(stat.avgRating.toFixed(2)),
                        totalReviews: stat.totalReviews
                    }
                ])
            );

            products = products.map((p) => {
                const obj = typeof p.toObject === "function" ? p.toObject() : p;
                const stat = statsMap.get(String(obj._id));
                return {
                    ...obj,
                    avgRating: stat ? stat.avgRating : 0,
                    totalReviews: stat ? stat.totalReviews : 0
                };
            });
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Products fetched successfully",
            data: { products },
            meta: buildMeta(page, limit, total)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/products/:slug
 * Returns active product by slug with dynamically aggregated approved review stats.
 */
const getProductBySlug = async (req, res, next) => {
    try {
        const product = await Product.findOne({
            slug: String(req.params.slug).trim().toLowerCase(),
            isActive: true
        })
            .populate("category", "name slug")
            .populate("collections", "name slug");

        if (!product) {
            throw new AppError("Product not found", 404, "NOT_FOUND");
        }

        const [reviewStats] = await Review.aggregate([
            { $match: { product: product._id, isApproved: true } },
            {
                $group: {
                    _id: "$product",
                    avgRating: { $avg: "$rating" },
                    totalReviews: { $sum: 1 }
                }
            }
        ]);

        const avgRating = reviewStats ? Number(reviewStats.avgRating.toFixed(2)) : 0;
        const totalReviews = reviewStats ? reviewStats.totalReviews : 0;

        return sendSuccess(res, {
            statusCode: 200,
            message: "Product fetched successfully",
            data: { product, avgRating, totalReviews }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/products
 */
const adminListProducts = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const filter = {};

        const adminSearch = parseSingleString(req.query.search, "search");
        if (adminSearch) {
            const regex = new RegExp(escapeRegex(adminSearch), "i");
            filter.$or = [{ name: regex }, { slug: regex }, { "variants.sku": regex }];
        }

        if (req.query.category !== undefined && req.query.category !== "") {
            const rawCat = parseSingleString(req.query.category, "category");
            if (!mongoose.Types.ObjectId.isValid(rawCat)) {
                throw new AppError("Invalid category filter", 400, "INVALID_ID");
            }
            filter.category = rawCat;
        }

        if (req.query.isActive !== undefined && req.query.isActive !== "") {
            filter.isActive = parseBooleanParam(req.query.isActive, "isActive");
        }

        if (req.query.stockStatus !== undefined && req.query.stockStatus !== "") {
            const stockStatus = parseEnumParam(req.query.stockStatus, ["in", "low", "out"], "stockStatus");
            if (stockStatus === "out") {
                filter.variants = { $elemMatch: { stock: 0 } };
            } else if (stockStatus === "low") {
                filter.$and = [
                    { variants: { $elemMatch: { stock: { $gt: 0, $lte: 5 } } } },
                    { variants: { $not: { $elemMatch: { stock: 0 } } } }
                ];
            } else if (stockStatus === "in") {
                filter.$and = [
                    { "variants.0": { $exists: true } },
                    { variants: { $not: { $elemMatch: { stock: { $lte: 5 } } } } }
                ];
            }
        }

        const [products, total] = await Promise.all([
            Product.find(filter)
                .populate("category", "name slug")
                .populate("collections", "name slug")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Product.countDocuments(filter)
        ]);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Products fetched successfully",
            data: { products },
            meta: buildMeta(page, limit, total)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/products/:productId
 */
const adminGetProduct = async (req, res, next) => {
    try {
        const { productId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(productId)) {
            throw new AppError("Invalid productId", 400, "INVALID_ID");
        }

        const product = await Product.findById(productId)
            .populate("category", "name slug")
            .populate("collections", "name slug");

        if (!product) {
            throw new AppError("Product not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Product fetched successfully",
            data: { product }
        });
    } catch (error) {
        return next(error);
    }
};

const validateCategoryReference = async (category) => {
    if (!mongoose.Types.ObjectId.isValid(category)) {
        throw new AppError("Invalid category id", 400, "INVALID_ID");
    }
    const categoryExists = await Category.exists({ _id: category });
    if (!categoryExists) {
        throw new AppError("Referenced category does not exist", 404, "NOT_FOUND");
    }
};

const validateCollectionsReferences = async (collections) => {
    if (!Array.isArray(collections)) {
        throw new AppError("collections must be an array", 400, "VALIDATION_ERROR");
    }
    if (collections.length === 0) return;

    const invalidCollection = collections.some((id) => !mongoose.Types.ObjectId.isValid(id));
    if (invalidCollection) {
        throw new AppError("Invalid collection id in collections", 400, "INVALID_ID");
    }
    const foundCount = await Collection.countDocuments({ _id: { $in: collections } });
    if (foundCount !== new Set(collections.map(String)).size) {
        throw new AppError("One or more referenced collections do not exist", 404, "NOT_FOUND");
    }
};

/**
 * POST /api/admin/products
 */
const createProduct = async (req, res, next) => {
    try {
        const {
            name,
            slug,
            description,
            category,
            collections,
            gender,
            fragranceFamily,
            topNotes,
            middleNotes,
            baseNotes,
            images,
            variants,
            isFeatured,
            isActive
        } = req.body;

        if (!name || !slug || !description || !category || !gender || !fragranceFamily) {
            throw new AppError(
                "name, slug, description, category, gender, and fragranceFamily are required",
                400,
                "VALIDATION_ERROR"
            );
        }

        await validateCategoryReference(category);

        if (collections !== undefined) {
            await validateCollectionsReferences(collections);
        }

        if (!Array.isArray(variants) || variants.length === 0) {
            throw new AppError("Product must have at least one variant", 400, "VALIDATION_ERROR");
        }

        const sanitizedVariants = variants.map((v, idx) => {
            validateNonNegativeSafeInt(v.price, `variants[${idx}].price`);
            const stockVal = v.stock === undefined ? 0 : v.stock;
            validateNonNegativeSafeInt(stockVal, `variants[${idx}].stock`);
            return {
                size: String(v.size || "").trim(),
                sku: String(v.sku || "").trim().toUpperCase(),
                price: v.price,
                stock: stockVal
            };
        });

        const sanitizedImages = sanitizeMediaUrlArray(images, "images") || [];

        const product = await Product.create({
            name: String(name).trim(),
            slug: String(slug).trim().toLowerCase(),
            description: String(description).trim(),
            category,
            collections: Array.isArray(collections) ? collections : [],
            gender,
            fragranceFamily: String(fragranceFamily).trim(),
            topNotes: Array.isArray(topNotes) ? topNotes : [],
            middleNotes: Array.isArray(middleNotes) ? middleNotes : [],
            baseNotes: Array.isArray(baseNotes) ? baseNotes : [],
            images: sanitizedImages,
            variants: sanitizedVariants,
            isFeatured: Boolean(isFeatured),
            isActive: isActive !== undefined ? Boolean(isActive) : true
        });

        return sendSuccess(res, {
            statusCode: 201,
            message: "Product created successfully",
            data: { product }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PUT /api/admin/products/:productId
 * Updates product metadata/variants while rejecting direct stock overwrites on existing variants.
 */
const updateProduct = async (req, res, next) => {
    try {
        const { productId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(productId)) {
            throw new AppError("Invalid productId", 400, "INVALID_ID");
        }

        const existingProduct = await Product.findById(productId);
        if (!existingProduct) {
            throw new AppError("Product not found", 404, "NOT_FOUND");
        }

        if (req.body.category !== undefined) {
            await validateCategoryReference(req.body.category);
        }

        if (req.body.collections !== undefined) {
            await validateCollectionsReferences(req.body.collections);
        }

        const updatableFields = [
            "name",
            "slug",
            "description",
            "category",
            "collections",
            "gender",
            "fragranceFamily",
            "topNotes",
            "middleNotes",
            "baseNotes",
            "images",
            "isFeatured",
            "isActive"
        ];

        for (const field of updatableFields) {
            if (req.body[field] !== undefined) {
                existingProduct[field] =
                    field === "images"
                        ? sanitizeMediaUrlArray(req.body.images, "images")
                        : req.body[field];
            }
        }

        if (req.body.variants !== undefined) {
            if (!Array.isArray(req.body.variants) || req.body.variants.length === 0) {
                throw new AppError("Product must have at least one variant", 400, "VALIDATION_ERROR");
            }

            const existingById = new Map(
                existingProduct.variants.map((v) => [String(v._id), v])
            );

            const nextVariants = req.body.variants.map((incoming, idx) => {
                validateNonNegativeSafeInt(incoming.price, `variants[${idx}].price`);

                const matchedExisting = incoming._id
                    ? existingById.get(String(incoming._id))
                    : null;

                if (matchedExisting) {
                    if (incoming.stock !== undefined && incoming.stock !== matchedExisting.stock) {
                        throw new AppError(
                            "Direct stock overwrites on existing variants are forbidden. Use PATCH /api/admin/products/:productId/variants/:variantId/stock.",
                            400,
                            "STOCK_UPDATE_FORBIDDEN"
                        );
                    }

                    return {
                        _id: matchedExisting._id,
                        size: String(incoming.size || matchedExisting.size).trim(),
                        sku: String(incoming.sku || matchedExisting.sku).trim().toUpperCase(),
                        price: incoming.price,
                        stock: matchedExisting.stock
                    };
                }

                const newStock = incoming.stock === undefined ? 0 : incoming.stock;
                validateNonNegativeSafeInt(newStock, `variants[${idx}].stock`);
                return {
                    size: String(incoming.size || "").trim(),
                    sku: String(incoming.sku || "").trim().toUpperCase(),
                    price: incoming.price,
                    stock: newStock
                };
            });

            existingProduct.variants = nextVariants;
        }

        await existingProduct.save();

        return sendSuccess(res, {
            statusCode: 200,
            message: "Product updated successfully",
            data: { product: existingProduct }
        });
    } catch (error) {
        return next(error);
    }
};

const RESTOCK_ALERT_BATCH_SIZE = 5;

const dispatchRestockAlerts = async ({ product, variantId }) => {
    const updatedVariant = product.variants.id(variantId);
    const sizeLabel = updatedVariant?.size ? ` (${updatedVariant.size})` : "";
    const clientBase = getFrontendUrl();
    const productUrl = `${clientBase}/product/${product.slug}`;

    const failedIds = [];

    while (true) {
        const batch = [];
        for (let i = 0; i < RESTOCK_ALERT_BATCH_SIZE; i += 1) {
            const filter = { product: product._id, variantId, status: "pending" };
            if (failedIds.length > 0) {
                filter._id = { $nin: failedIds };
            }
            const claimed = await StockAlert.findOneAndUpdate(
                filter,
                { $set: { status: "processing" } },
                { returnDocument: "after" }
            );
            if (!claimed) break;
            batch.push(claimed);
        }

        if (batch.length === 0) break;

        await Promise.allSettled(
            batch.map(async (alert) => {
                try {
                    await sendEmail({
                        to: alert.email,
                        subject: `${product.name}${sizeLabel} is back in stock — Aurelia`,
                        text: `Good news! ${product.name}${sizeLabel} is now back in stock. Shop it here: ${productUrl}`
                    });
                    await StockAlert.updateOne(
                        { _id: alert._id, status: "processing" },
                        { $set: { status: "notified", notifiedAt: new Date() } }
                    );
                } catch (emailErr) {
                    failedIds.push(alert._id);
                    console.error("Failed to send restock alert email:", emailErr?.message || emailErr);
                    await StockAlert.updateOne(
                        { _id: alert._id, status: "processing" },
                        { $set: { status: "pending" } }
                    );
                }
            })
        );
    }
};

/**
 * PATCH /api/admin/products/:productId/variants/:variantId/stock
 * Dedicated atomic stock update endpoint for a single variant.
 */
const updateVariantStock = async (req, res, next) => {
    try {
        const { productId, variantId } = req.params;
        const { stock } = req.body;

        if (!mongoose.Types.ObjectId.isValid(productId) || !mongoose.Types.ObjectId.isValid(variantId)) {
            throw new AppError("Invalid productId or variantId", 400, "INVALID_ID");
        }

        validateNonNegativeSafeInt(stock, "stock");

        const product = await Product.findOneAndUpdate(
            { _id: productId, "variants._id": variantId },
            { $set: { "variants.$.stock": stock } },
            { returnDocument: "after", runValidators: true }
        );

        if (!product) {
            throw new AppError("Product or variant not found", 404, "NOT_FOUND");
        }

        if (stock > 0) {
            void dispatchRestockAlerts({ product, variantId }).catch((err) => {
                console.error("Failed to dispatch restock alerts:", err?.message || err);
            });
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Variant stock updated successfully",
            data: { product }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * DELETE /api/admin/products/:productId
 * Soft-deactivates the product (isActive: false).
 */
const deleteProduct = async (req, res, next) => {
    try {
        const { productId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(productId)) {
            throw new AppError("Invalid productId", 400, "INVALID_ID");
        }

        const product = await Product.findByIdAndUpdate(
            productId,
            { $set: { isActive: false } },
            { returnDocument: "after" }
        );

        if (!product) {
            throw new AppError("Product not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Product deactivated successfully",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/admin/uploads/signature
 * Generates signed Cloudinary upload parameters using server-allowlisted folder & format constraints.
 */
const getUploadSignature = async (req, res, next) => {
    try {
        const { type } = req.body;
        const folder = UPLOAD_FOLDER_MAP[type];

        if (!folder) {
            throw new AppError(
                `Invalid upload type. Allowed: ${Object.keys(UPLOAD_FOLDER_MAP).join(", ")}`,
                400,
                "VALIDATION_ERROR"
            );
        }

        const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
        const apiKey = process.env.CLOUDINARY_API_KEY;
        const apiSecret = process.env.CLOUDINARY_API_SECRET;

        if (!cloudName || !apiKey || !apiSecret) {
            throw new AppError("Cloudinary credentials are not configured", 500, "CLOUDINARY_NOT_CONFIGURED");
        }

        const timestamp = Math.floor(Date.now() / 1000);
        const allowedFormats = ["jpg", "jpeg", "png", "webp"];
        const uploadPreset = (process.env.CLOUDINARY_UPLOAD_PRESET || "").trim();
        if (process.env.NODE_ENV === "production" && !uploadPreset) {
            throw new AppError(
                "CLOUDINARY_UPLOAD_PRESET is required in production",
                500,
                "CLOUDINARY_PRESET_NOT_CONFIGURED"
            );
        }
        const paramsToSign = {
            timestamp,
            folder,
            allowed_formats: allowedFormats.join(","),
            ...(uploadPreset ? { upload_preset: uploadPreset } : {})
        };

        const signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Upload signature generated successfully",
            data: {
                timestamp,
                signature,
                apiKey,
                cloudName,
                folder,
                allowedFormats,
                maxFileSize: 5 * 1024 * 1024,
                ...(uploadPreset ? { uploadPreset } : {})
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/products/:productId/notify
 * Registers an email alert when a specific out-of-stock variant is restocked.
 */
const subscribeStockAlert = async (req, res, next) => {
    try {
        const { productId } = req.params;
        const { variantId, email } = req.body;

        if (!mongoose.Types.ObjectId.isValid(productId) || !mongoose.Types.ObjectId.isValid(variantId)) {
            throw new AppError("Invalid productId or variantId", 400, "INVALID_ID");
        }

        const normalizedEmail = await validateEmailWithMx(email);

        const product = await Product.findOne({ _id: productId, isActive: true });
        if (!product) {
            throw new AppError("Product not found", 404, "NOT_FOUND");
        }

        const variant = product.variants.id(variantId);
        if (!variant) {
            throw new AppError("Variant not found", 404, "NOT_FOUND");
        }

        if (variant.stock > 0) {
            throw new AppError("This fragrance variant is currently in stock", 400, "ALREADY_IN_STOCK");
        }

        const alert = await StockAlert.findOneAndUpdate(
            { product: product._id, variantId: variant._id, email: normalizedEmail },
            { $set: { status: "pending", notifiedAt: null } },
            { upsert: true, returnDocument: "after", runValidators: true }
        );

        return sendSuccess(res, {
            statusCode: 200,
            message: `We'll notify ${normalizedEmail} when ${product.name} (${variant.size}) is back in stock.`,
            data: { alert }
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    listProducts,
    getProductBySlug,
    adminListProducts,
    adminGetProduct,
    createProduct,
    updateProduct,
    updateVariantStock,
    deleteProduct,
    getUploadSignature,
    subscribeStockAlert
};
