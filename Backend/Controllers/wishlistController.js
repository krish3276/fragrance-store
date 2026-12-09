const mongoose = require("mongoose");
const Wishlist = require("../Models/wishlist");
const Product = require("../Models/product");
const AppError = require("../utils/AppError");
const { sendSuccess } = require("../utils/apiResponse");

const fetchPopulatedWishlist = async (userId) => {
    const wishlist = await Wishlist.findOne({ user: userId }).populate({
        path: "products",
        match: { isActive: true },
        select: "name slug images variants gender fragranceFamily isFeatured"
    });

    return (wishlist?.products || []).filter(Boolean);
};

/**
 * GET /api/wishlist
 */
const getWishlist = async (req, res, next) => {
    try {
        const products = await fetchPopulatedWishlist(req.userId);
        return sendSuccess(res, {
            statusCode: 200,
            message: "Wishlist fetched successfully",
            data: { products }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/wishlist/:productId
 */
const addToWishlist = async (req, res, next) => {
    try {
        const { productId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(productId)) {
            throw new AppError("Invalid productId", 400, "INVALID_ID");
        }

        const isActiveProduct = await Product.exists({ _id: productId, isActive: true });
        if (!isActiveProduct) {
            throw new AppError("Product not found or inactive", 404, "NOT_FOUND");
        }

        try {
            await Wishlist.findOneAndUpdate(
                { user: req.userId },
                { $addToSet: { products: productId } },
                { upsert: true, returnDocument: "after" }
            );
        } catch (error) {
            if (error.code === 11000) {
                await Wishlist.updateOne(
                    { user: req.userId },
                    { $addToSet: { products: productId } }
                );
            } else {
                throw error;
            }
        }

        const products = await fetchPopulatedWishlist(req.userId);
        return sendSuccess(res, {
            statusCode: 200,
            message: "Product added to wishlist",
            data: { products }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * DELETE /api/wishlist/:productId
 */
const removeFromWishlist = async (req, res, next) => {
    try {
        const { productId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(productId)) {
            throw new AppError("Invalid productId", 400, "INVALID_ID");
        }

        await Wishlist.updateOne(
            { user: req.userId },
            { $pull: { products: productId } }
        );

        const products = await fetchPopulatedWishlist(req.userId);
        return sendSuccess(res, {
            statusCode: 200,
            message: "Product removed from wishlist",
            data: { products }
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    getWishlist,
    addToWishlist,
    removeFromWishlist
};
