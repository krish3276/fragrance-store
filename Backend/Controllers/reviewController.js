const mongoose = require("mongoose");
const { v2: cloudinary } = require("cloudinary");
const Review = require("../Models/review");
const Product = require("../Models/product");
const Order = require("../Models/order");
const AppError = require("../utils/AppError");
const { sendSuccess } = require("../utils/apiResponse");
const { parsePagination, buildMeta, parseBooleanParam } = require("../utils/pagination");

const sanitizeReviewImages = (images) => {
    if (images === undefined) return undefined;
    if (!Array.isArray(images)) {
        throw new AppError("images must be an array of URLs", 400, "VALIDATION_ERROR");
    }
    if (images.length > 3) {
        throw new AppError("You can upload up to 3 images per review", 400, "VALIDATION_ERROR");
    }
    return images.map((url, idx) => {
        const trimmed = String(url || "").trim();
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
                throw new Error("Invalid protocol");
            }
            return trimmed;
        } catch {
            throw new AppError(`images[${idx}] must be a valid http/https URL`, 400, "VALIDATION_ERROR");
        }
    });
};

/**
 * GET /api/reviews/featured
 * Public approved reviews for storefront homepage display.
 */
const getFeaturedReviews = async (req, res, next) => {
    try {
        const requestedLimit = Number(req.query.limit || 4);
        const limit = Number.isFinite(requestedLimit)
            ? Math.min(12, Math.max(1, Math.trunc(requestedLimit)))
            : 4;

        const reviews = await Review.find({ isApproved: true })
            .populate("user", "name")
            .populate("product", "name slug images")
            .sort({ rating: -1, createdAt: -1 })
            .limit(limit)
            .lean();

        return sendSuccess(res, {
            statusCode: 200,
            message: "Featured reviews fetched successfully",
            data: { reviews }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/reviews/upload-signature
 * Generates signed Cloudinary upload parameters for authenticated customer review photos.
 */
const getReviewUploadSignature = async (req, res, next) => {
    try {
        const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
        const apiKey = process.env.CLOUDINARY_API_KEY;
        const apiSecret = process.env.CLOUDINARY_API_SECRET;

        if (!cloudName || !apiKey || !apiSecret) {
            throw new AppError("Cloudinary credentials are not configured", 500, "CLOUDINARY_NOT_CONFIGURED");
        }

        const timestamp = Math.floor(Date.now() / 1000);
        const folder = "fragrance-store/reviews";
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
            message: "Review upload signature generated successfully",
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
 * GET /api/products/:productId/reviews
 * Public approved reviews + dynamically aggregated avgRating and totalReviews.
 */
const getProductReviews = async (req, res, next) => {
    try {
        const { productId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(productId)) {
            throw new AppError("Invalid productId", 400, "INVALID_ID");
        }

        const { page, limit, skip } = parsePagination(req.query);
        const productObjectId = new mongoose.Types.ObjectId(productId);

        const [reviews, total, stats] = await Promise.all([
            Review.find({ product: productObjectId, isApproved: true })
                .populate("user", "name")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Review.countDocuments({ product: productObjectId, isApproved: true }),
            Review.aggregate([
                { $match: { product: productObjectId, isApproved: true } },
                {
                    $group: {
                        _id: "$product",
                        avgRating: { $avg: "$rating" },
                        totalReviews: { $sum: 1 }
                    }
                }
            ])
        ]);

        const avgRating = stats.length ? Number(stats[0].avgRating.toFixed(2)) : 0;
        const totalReviews = stats.length ? stats[0].totalReviews : 0;

        return sendSuccess(res, {
            statusCode: 200,
            message: "Product reviews fetched successfully",
            data: { reviews, avgRating, totalReviews },
            meta: buildMeta(page, limit, total)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/reviews
 * Only customers with a Delivered order containing productId may post a review.
 */
const createReview = async (req, res, next) => {
    try {
        const { productId, rating, comment, images } = req.body;

        if (!mongoose.Types.ObjectId.isValid(productId)) {
            throw new AppError("Invalid productId", 400, "INVALID_ID");
        }

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            throw new AppError("rating must be an integer between 1 and 5", 400, "VALIDATION_ERROR");
        }

        if (!comment || !String(comment).trim()) {
            throw new AppError("comment is required", 400, "VALIDATION_ERROR");
        }

        const productExists = await Product.exists({ _id: productId, isActive: true });
        if (!productExists) {
            throw new AppError("Product not found or inactive", 404, "NOT_FOUND");
        }

        const hasDeliveredOrder = await Order.exists({
            user: req.userId,
            orderStatus: "Delivered",
            "items.product": productId
        });

        if (!hasDeliveredOrder) {
            throw new AppError(
                "Only customers who have received this product can write a review",
                403,
                "VERIFIED_PURCHASE_REQUIRED"
            );
        }

        const sanitizedImages = sanitizeReviewImages(images) || [];

        const review = await Review.create({
            user: req.userId,
            product: productId,
            rating,
            comment: String(comment).trim(),
            images: sanitizedImages,
            isVerifiedPurchase: true,
            isApproved: true
        });

        return sendSuccess(res, {
            statusCode: 201,
            message: "Review submitted successfully",
            data: { review }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PUT /api/reviews/:reviewId
 */
const updateOwnReview = async (req, res, next) => {
    try {
        const { reviewId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(reviewId)) {
            throw new AppError("Invalid reviewId", 400, "INVALID_ID");
        }

        const updates = {};
        if (req.body.rating !== undefined) {
            if (!Number.isInteger(req.body.rating) || req.body.rating < 1 || req.body.rating > 5) {
                throw new AppError("rating must be an integer between 1 and 5", 400, "VALIDATION_ERROR");
            }
            updates.rating = req.body.rating;
        }
        if (req.body.comment !== undefined) {
            const trimmed = String(req.body.comment).trim();
            if (!trimmed) {
                throw new AppError("comment cannot be empty", 400, "VALIDATION_ERROR");
            }
            updates.comment = trimmed;
        }
        if (req.body.images !== undefined) {
            updates.images = sanitizeReviewImages(req.body.images);
        }

        const review = await Review.findOneAndUpdate(
            { _id: reviewId, user: req.userId },
            { $set: updates },
            { returnDocument: "after", runValidators: true }
        );

        if (!review) {
            throw new AppError("Review not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Review updated successfully",
            data: { review }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * DELETE /api/reviews/:reviewId
 */
const deleteOwnReview = async (req, res, next) => {
    try {
        const { reviewId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(reviewId)) {
            throw new AppError("Invalid reviewId", 400, "INVALID_ID");
        }

        const deleted = await Review.findOneAndDelete({ _id: reviewId, user: req.userId });
        if (!deleted) {
            throw new AppError("Review not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Review deleted successfully",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/reviews
 */
const adminListReviews = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const filter = {};

        if (req.query.isApproved !== undefined && req.query.isApproved !== "") {
            filter.isApproved = parseBooleanParam(req.query.isApproved, "isApproved");
        }
        if (req.query.productId) {
            if (!mongoose.Types.ObjectId.isValid(req.query.productId)) {
                throw new AppError("Invalid productId filter", 400, "INVALID_ID");
            }
            filter.product = req.query.productId;
        }

        const [reviews, total] = await Promise.all([
            Review.find(filter)
                .populate("user", "name email")
                .populate("product", "name slug")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Review.countDocuments(filter)
        ]);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Reviews fetched successfully",
            data: { reviews },
            meta: buildMeta(page, limit, total)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PATCH /api/admin/reviews/:reviewId/approval
 */
const adminUpdateReviewApproval = async (req, res, next) => {
    try {
        const { reviewId } = req.params;
        const { isApproved } = req.body;

        if (!mongoose.Types.ObjectId.isValid(reviewId)) {
            throw new AppError("Invalid reviewId", 400, "INVALID_ID");
        }
        if (typeof isApproved !== "boolean") {
            throw new AppError("isApproved must be a boolean", 400, "VALIDATION_ERROR");
        }

        const review = await Review.findByIdAndUpdate(
            reviewId,
            { $set: { isApproved } },
            { returnDocument: "after" }
        );

        if (!review) {
            throw new AppError("Review not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Review approval updated successfully",
            data: { review }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * DELETE /api/admin/reviews/:reviewId
 */
const adminDeleteReview = async (req, res, next) => {
    try {
        const { reviewId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(reviewId)) {
            throw new AppError("Invalid reviewId", 400, "INVALID_ID");
        }

        const deleted = await Review.findByIdAndDelete(reviewId);
        if (!deleted) {
            throw new AppError("Review not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Review deleted successfully",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    getFeaturedReviews,
    getReviewUploadSignature,
    getProductReviews,
    createReview,
    updateOwnReview,
    deleteOwnReview,
    adminListReviews,
    adminUpdateReviewApproval,
    adminDeleteReview
};
