const mongoose = require("mongoose");
const Coupon = require("../Models/coupon");
const CouponUsage = require("../Models/couponUsage");
const Cart = require("../Models/cart");
const AppError = require("../utils/AppError");
const { sendSuccess } = require("../utils/apiResponse");
const { parsePagination, buildMeta, parseBooleanParam } = require("../utils/pagination");
const { buildCartResponseData } = require("./cartController");
const { calculateCouponDiscount } = require("../utils/coupon");

const validateCouponMonetaryFields = (body) => {
    const { discountType, discountValue, minimumOrderAmount, maxDiscount, usageLimit, perUserLimit } = body;

    if (discountType !== undefined && !["percentage", "fixed"].includes(discountType)) {
        throw new AppError("discountType must be percentage or fixed", 400, "VALIDATION_ERROR");
    }

    if (discountValue !== undefined) {
        if (discountType === "percentage") {
            if (typeof discountValue !== "number" || Number.isNaN(discountValue) || discountValue <= 0 || discountValue > 100) {
                throw new AppError("Percentage discountValue must be > 0 and <= 100", 400, "VALIDATION_ERROR");
            }
        } else if (!Number.isSafeInteger(discountValue) || discountValue < 0) {
            throw new AppError("Fixed discountValue must be a non-negative safe integer in paise", 400, "VALIDATION_ERROR");
        }
    }

    if (minimumOrderAmount !== undefined && (!Number.isSafeInteger(minimumOrderAmount) || minimumOrderAmount < 0)) {
        throw new AppError("minimumOrderAmount must be a non-negative safe integer in paise", 400, "VALIDATION_ERROR");
    }

    if (maxDiscount !== undefined && maxDiscount !== null && (!Number.isSafeInteger(maxDiscount) || maxDiscount < 0)) {
        throw new AppError("maxDiscount must be null or a non-negative safe integer in paise", 400, "VALIDATION_ERROR");
    }

    if (usageLimit !== undefined && usageLimit !== null && (!Number.isInteger(usageLimit) || usageLimit < 1)) {
        throw new AppError("usageLimit must be null or an integer >= 1", 400, "VALIDATION_ERROR");
    }

    if (perUserLimit !== undefined && perUserLimit !== null && (!Number.isInteger(perUserLimit) || perUserLimit < 1)) {
        throw new AppError("perUserLimit must be null or an integer >= 1", 400, "VALIDATION_ERROR");
    }
};

/**
 * POST /api/coupons/validate
 * Validates a coupon code against the user's current server-calculated cart subtotal.
 */
const validateCoupon = async (req, res, next) => {
    try {
        const { code } = req.body;
        if (!code || !String(code).trim()) {
            throw new AppError("Coupon code is required", 400, "VALIDATION_ERROR");
        }

        const normalizedCode = String(code).trim().toUpperCase();
        const cart = await Cart.findOne({ user: req.userId });
        const { items, subtotal } = await buildCartResponseData(cart);

        if (items.length === 0 || subtotal <= 0) {
            throw new AppError("Your cart is empty", 400, "EMPTY_CART");
        }

        const now = new Date();
        const coupon = await Coupon.findOne({ code: normalizedCode });

        if (!coupon || !coupon.isActive || coupon.startDate > now || coupon.expiryDate <= now) {
            throw new AppError("Coupon is invalid or expired", 400, "COUPON_INVALID_OR_EXPIRED");
        }

        if (subtotal < coupon.minimumOrderAmount) {
            const minRupees = coupon.minimumOrderAmount / 100;
            const formattedMin = new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: "INR",
                maximumFractionDigits: minRupees % 1 === 0 ? 0 : 2
            }).format(minRupees);
            throw new AppError(
                `Minimum order amount of ${formattedMin} is required for this coupon`,
                400,
                "COUPON_MIN_ORDER_NOT_MET"
            );
        }

        if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
            throw new AppError("Coupon usage limit reached", 409, "COUPON_LIMIT_REACHED");
        }

        if (coupon.perUserLimit != null) {
            const usage = await CouponUsage.findOne({ coupon: coupon._id, user: req.userId });
            if (usage && usage.count >= coupon.perUserLimit) {
                throw new AppError("You have already reached the usage limit for this coupon", 409, "COUPON_LIMIT_REACHED");
            }
        }

        const discount = calculateCouponDiscount(coupon, subtotal);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Coupon is valid",
            data: {
                code: coupon.code,
                discountType: coupon.discountType,
                discountValue: coupon.discountValue,
                discount,
                finalSubtotal: subtotal - discount
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/coupons/available
 * Returns all currently active coupons eligible for the user's current cart subtotal
 * and within global & per-user usage limits.
 */
const getAvailableCoupons = async (req, res, next) => {
    try {
        const cart = await Cart.findOne({ user: req.userId });
        const { items, subtotal } = await buildCartResponseData(cart);

        if (items.length === 0 || subtotal <= 0) {
            return sendSuccess(res, {
                statusCode: 200,
                message: "Available coupons fetched",
                data: { coupons: [] }
            });
        }

        const now = new Date();
        const candidates = await Coupon.find({
            isActive: true,
            startDate: { $lte: now },
            expiryDate: { $gt: now },
            minimumOrderAmount: { $lte: subtotal }
        }).lean();

        const withinGlobalLimit = candidates.filter(
            (coupon) => coupon.usageLimit == null || coupon.usedCount < coupon.usageLimit
        );

        if (withinGlobalLimit.length === 0) {
            return sendSuccess(res, {
                statusCode: 200,
                message: "Available coupons fetched",
                data: { coupons: [] }
            });
        }

        const usages = await CouponUsage.find({
            user: req.userId,
            coupon: { $in: withinGlobalLimit.map((c) => c._id) }
        }).lean();

        const usageByCouponId = new Map(
            usages.map((u) => [String(u.coupon), u.count || 0])
        );

        const eligible = withinGlobalLimit
            .filter((coupon) => {
                if (coupon.perUserLimit == null) return true;
                const usedByUser = usageByCouponId.get(String(coupon._id)) || 0;
                return usedByUser < coupon.perUserLimit;
            })
            .map((coupon) => {
                const discount = calculateCouponDiscount(coupon, subtotal);
                return {
                    _id: coupon._id,
                    code: coupon.code,
                    discountType: coupon.discountType,
                    discountValue: coupon.discountValue,
                    minimumOrderAmount: coupon.minimumOrderAmount,
                    maxDiscount: coupon.maxDiscount,
                    expiryDate: coupon.expiryDate,
                    discount,
                    finalSubtotal: Math.max(0, subtotal - discount)
                };
            })
            .filter((c) => c.discount > 0)
            .sort((a, b) => b.discount - a.discount);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Available coupons fetched",
            data: { coupons: eligible }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/coupons
 */
const adminListCoupons = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const filter = {};

        if (req.query.isActive !== undefined && req.query.isActive !== "") {
            filter.isActive = parseBooleanParam(req.query.isActive, "isActive");
        }

        const [coupons, total] = await Promise.all([
            Coupon.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
            Coupon.countDocuments(filter)
        ]);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Coupons fetched successfully",
            data: { coupons },
            meta: buildMeta(page, limit, total)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/admin/coupons
 */
const createCoupon = async (req, res, next) => {
    try {
        const {
            code,
            discountType,
            discountValue,
            minimumOrderAmount = 0,
            maxDiscount = null,
            usageLimit = null,
            perUserLimit = 1,
            startDate,
            expiryDate,
            isActive = true
        } = req.body;

        if (!code || !discountType || discountValue === undefined || !startDate || !expiryDate) {
            throw new AppError(
                "code, discountType, discountValue, startDate, and expiryDate are required",
                400,
                "VALIDATION_ERROR"
            );
        }

        validateCouponMonetaryFields({
            discountType,
            discountValue,
            minimumOrderAmount,
            maxDiscount,
            usageLimit,
            perUserLimit
        });

        const coupon = await Coupon.create({
            code: String(code).trim().toUpperCase(),
            discountType,
            discountValue,
            minimumOrderAmount,
            maxDiscount,
            usageLimit,
            perUserLimit,
            startDate: new Date(startDate),
            expiryDate: new Date(expiryDate),
            isActive: Boolean(isActive)
        });

        return sendSuccess(res, {
            statusCode: 201,
            message: "Coupon created successfully",
            data: { coupon }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PUT /api/admin/coupons/:couponId
 */
const updateCoupon = async (req, res, next) => {
    try {
        const { couponId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(couponId)) {
            throw new AppError("Invalid couponId", 400, "INVALID_ID");
        }

        const existing = await Coupon.findById(couponId);
        if (!existing) {
            throw new AppError("Coupon not found", 404, "NOT_FOUND");
        }

        const effectiveDiscountType = req.body.discountType ?? existing.discountType;
        validateCouponMonetaryFields({
            discountType: effectiveDiscountType,
            discountValue: req.body.discountValue ?? existing.discountValue,
            minimumOrderAmount: req.body.minimumOrderAmount,
            maxDiscount: req.body.maxDiscount,
            usageLimit: req.body.usageLimit,
            perUserLimit: req.body.perUserLimit
        });

        const updatableFields = [
            "code",
            "discountType",
            "discountValue",
            "minimumOrderAmount",
            "maxDiscount",
            "usageLimit",
            "perUserLimit",
            "startDate",
            "expiryDate",
            "isActive"
        ];

        for (const field of updatableFields) {
            if (req.body[field] !== undefined) {
                if (field === "code") {
                    existing.code = String(req.body.code).trim().toUpperCase();
                } else if (field === "startDate" || field === "expiryDate") {
                    existing[field] = new Date(req.body[field]);
                } else {
                    existing[field] = req.body[field];
                }
            }
        }

        await existing.save();

        return sendSuccess(res, {
            statusCode: 200,
            message: "Coupon updated successfully",
            data: { coupon: existing }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * DELETE /api/admin/coupons/:couponId
 * Soft-deactivates if already used; deletes if never used.
 */
const deleteCoupon = async (req, res, next) => {
    try {
        const { couponId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(couponId)) {
            throw new AppError("Invalid couponId", 400, "INVALID_ID");
        }

        const coupon = await Coupon.findById(couponId);
        if (!coupon) {
            throw new AppError("Coupon not found", 404, "NOT_FOUND");
        }

        if (coupon.usedCount > 0) {
            coupon.isActive = false;
            await coupon.save();
        } else {
            await Coupon.findByIdAndDelete(couponId);
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Coupon deleted/deactivated successfully",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    validateCoupon,
    getAvailableCoupons,
    adminListCoupons,
    createCoupon,
    updateCoupon,
    deleteCoupon
};
