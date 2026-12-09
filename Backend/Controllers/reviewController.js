const mongoose = require("mongoose");
const Review = require("../Models/review");
const Product = require("../Models/product");
const Order = require("../Models/order");
const AppError = require("../utils/AppError");
const { sendSuccess } = require("../utils/apiResponse");
const { parsePagination, buildMeta } = require("../utils/pagination");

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
        const { productId, rating, comment } = req.body;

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

        const review = await Review.create({
            user: req.userId,
            product: productId,
            rating,
            comment: String(comment).trim(),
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

        if (req.query.isApproved !== undefined) {
            filter.isApproved = req.query.isApproved === "true";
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
    getProductReviews,
    createReview,
    updateOwnReview,
    deleteOwnReview,
    adminListReviews,
    adminUpdateReviewApproval,
    adminDeleteReview
};
