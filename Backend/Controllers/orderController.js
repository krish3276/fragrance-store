const mongoose = require("mongoose");
const Order = require("../Models/order");
const Cart = require("../Models/cart");
const Product = require("../Models/product");
const Coupon = require("../Models/coupon");
const CouponUsage = require("../Models/couponUsage");
const Counter = require("../Models/counter");
const StoreSettings = require("../Models/storeSettings");
const AppError = require("../utils/AppError");
const { sendSuccess } = require("../utils/apiResponse");
const {
    parsePagination,
    buildMeta,
    escapeRegex,
    parseSingleString,
    parseEnumParam
} = require("../utils/pagination");
const { runInTransaction } = require("../utils/transaction");
const { calculateCouponDiscount } = require("../utils/coupon");
const { restoreOrderReservations, cancelOrderTransaction } = require("../services/refundService");
const { selectivelyClearCart } = require("../services/paymentService");
const { sendOrderConfirmationEmail, sendOrderStatusEmail } = require("../services/emailService");

const MAX_CHECKOUT_ATTEMPTS = 3;
const PAYMENT_WINDOW_MS = 15 * 60 * 1000;

const normalizeShippingAddress = (addr = {}) => {
    const clean = (val, fallback = "") => (val == null || String(val).trim() === "" ? fallback : String(val).trim());
    return {
        fullName: clean(addr.fullName),
        phone: clean(addr.phone),
        addressLine1: clean(addr.addressLine1),
        addressLine2: clean(addr.addressLine2),
        city: clean(addr.city),
        state: clean(addr.state),
        postalCode: clean(addr.postalCode),
        country: clean(addr.country, "India")
    };
};

const normalizeCouponCode = (couponCode) =>
    typeof couponCode === "string" && couponCode.trim() !== "" ? couponCode.trim().toUpperCase() : null;

const buildCanonicalSnapshot = ({ items = [], couponCode = null, shippingAddress = {} }) => {
    const merged = new Map();
    for (const item of items) {
        const key = `${String(item.product)}:${String(item.variantId)}`;
        merged.set(key, (merged.get(key) || 0) + Number(item.quantity));
    }

    const normalizedItems = Array.from(merged.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, quantity]) => {
            const [product, variantId] = key.split(":");
            return { product, variantId, quantity };
        });

    return JSON.stringify({
        items: normalizedItems,
        couponCode: normalizeCouponCode(couponCode),
        shippingAddress: normalizeShippingAddress(shippingAddress)
    });
};

const generateOrderNumber = async () => {
    for (let i = 0; i < 3; i += 1) {
        try {
            const counter = await Counter.findOneAndUpdate(
                { name: "order_number" },
                { $inc: { seq: 1 } },
                { upsert: true, returnDocument: "after" }
            );
            return `ORD-${10000 + counter.seq}`;
        } catch (err) {
            if (err.code === 11000 && i < 2) continue;
            throw err;
        }
    }
};

const aggregateCartItems = (items = []) => {
    const map = new Map();
    for (const item of items) {
        const key = `${String(item.product)}:${String(item.variantId)}`;
        const existing = map.get(key);
        if (existing) {
            existing.quantity += item.quantity;
        } else {
            map.set(key, {
                product: item.product,
                variantId: item.variantId,
                quantity: item.quantity
            });
        }
    }
    return Array.from(map.values());
};

/**
 * POST /api/orders/checkout
 */
const checkout = async (req, res, next) => {
    try {
        const { shippingAddress, paymentMethod, couponCode } = req.body;

        if (!["COD", "Razorpay"].includes(paymentMethod)) {
            throw new AppError("paymentMethod must be COD or Razorpay", 400, "VALIDATION_ERROR");
        }

        const normalizedAddress = normalizeShippingAddress(shippingAddress);
        if (
            !normalizedAddress.fullName ||
            !normalizedAddress.phone ||
            !normalizedAddress.addressLine1 ||
            !normalizedAddress.city ||
            !normalizedAddress.state ||
            !normalizedAddress.postalCode
        ) {
            throw new AppError(
                "shippingAddress requires fullName, phone, addressLine1, city, state, and postalCode",
                400,
                "VALIDATION_ERROR"
            );
        }

        const normalizedCoupon = normalizeCouponCode(couponCode);

        for (let attempt = 0; attempt < MAX_CHECKOUT_ATTEMPTS; attempt += 1) {
            const preCart = await Cart.findOne({ user: req.userId });
            const preAggregatedItems = aggregateCartItems(preCart?.items || []);
            if (preAggregatedItems.length === 0) {
                throw new AppError("Your cart is empty", 400, "EMPTY_CART");
            }

            // 1. Handle existing pending Razorpay order (expired or active reuse/replacement)
            if (paymentMethod === "Razorpay") {
                const existingPending = await Order.findOne({
                    user: req.userId,
                    paymentMethod: "Razorpay",
                    orderStatus: "Pending",
                    paymentStatus: "Pending"
                });

                if (existingPending) {
                    const now = new Date();
                    if (existingPending.paymentExpiresAt && existingPending.paymentExpiresAt <= now) {
                        await runInTransaction(async (session) => {
                            const expiredOrder = await Order.findOneAndUpdate(
                                {
                                    _id: existingPending._id,
                                    orderStatus: "Pending",
                                    paymentStatus: "Pending"
                                },
                                {
                                    $set: {
                                        orderStatus: "Cancelled",
                                        paymentStatus: "Failed",
                                        cancelledAt: new Date(),
                                        cancellationReason: "Payment expired before new checkout"
                                    }
                                },
                                { session, returnDocument: "after" }
                            );
                            if (expiredOrder) {
                                await restoreOrderReservations(expiredOrder, session);
                            }
                        });
                    } else {
                        const existingSnap = buildCanonicalSnapshot({
                            items: existingPending.items,
                            couponCode: existingPending.couponCode,
                            shippingAddress: existingPending.shippingAddress
                        });
                        const incomingSnap = buildCanonicalSnapshot({
                            items: preAggregatedItems,
                            couponCode: normalizedCoupon,
                            shippingAddress: normalizedAddress
                        });

                        if (existingSnap === incomingSnap) {
                            return sendSuccess(res, {
                                statusCode: 200,
                                message: "Reusing existing active pending order",
                                data: { order: existingPending }
                            });
                        }

                        const replacementResult = await runInTransaction(async (session) => {
                            const cancelledOld = await Order.findOneAndUpdate(
                                {
                                    _id: existingPending._id,
                                    orderStatus: "Pending",
                                    paymentStatus: "Pending"
                                },
                                {
                                    $set: {
                                        orderStatus: "Cancelled",
                                        paymentStatus: "Failed",
                                        cancelledAt: new Date(),
                                        cancellationReason: "Replaced by updated checkout"
                                    }
                                },
                                { session, returnDocument: "after" }
                            );
                            if (cancelledOld) {
                                await restoreOrderReservations(cancelledOld, session);
                            }
                            return cancelledOld;
                        });

                        if (!replacementResult) {
                            const freshExisting = await Order.findById(existingPending._id);
                            if (
                                freshExisting &&
                                (freshExisting.paymentStatus === "Paid" ||
                                    ["Confirmed", "Processing", "Shipped", "Delivered"].includes(freshExisting.orderStatus))
                            ) {
                                throw new AppError("Your pending order was already paid", 409, "ORDER_ALREADY_PAID");
                            }
                            continue;
                        }
                    }
                }
            }

            // 2. Generate orderNumber outside transaction to avoid Counter write hot-spot
            const orderNumber = await generateOrderNumber();

            // 3. Execute atomic checkout transaction
            try {
                const createdOrder = await runInTransaction(async (session) => {
                    const cart = await Cart.findOne({ user: req.userId }).session(session);
                    const aggregatedItems = aggregateCartItems(cart?.items || []);
                    if (aggregatedItems.length === 0) {
                        throw new AppError("Your cart is empty", 400, "EMPTY_CART");
                    }

                    const settingsDoc = await StoreSettings.findOne({ key: "global" }).session(session);
                    const defaultShippingCharge = settingsDoc?.defaultShippingCharge ?? 4900;
                    const freeShippingThreshold = settingsDoc?.freeShippingThreshold ?? 99900;
                    const codEnabled = settingsDoc?.codEnabled ?? true;

                    if (paymentMethod === "COD" && !codEnabled) {
                        throw new AppError("Cash on Delivery is currently disabled", 400, "COD_DISABLED");
                    }

                    const orderItems = [];
                    let subtotal = 0;

                    for (const item of aggregatedItems) {
                        const updatedProduct = await Product.findOneAndUpdate(
                            {
                                _id: item.product,
                                isActive: true,
                                variants: {
                                    $elemMatch: {
                                        _id: item.variantId,
                                        stock: { $gte: item.quantity }
                                    }
                                }
                            },
                            { $inc: { "variants.$.stock": -item.quantity } },
                            { session, returnDocument: "after" }
                        );

                        if (!updatedProduct) {
                            throw new AppError(
                                "One or more cart items are unavailable or out of stock",
                                400,
                                "INSUFFICIENT_STOCK"
                            );
                        }

                        const variant = updatedProduct.variants.id(item.variantId);
                        const unitPrice = variant.price;
                        const totalPrice = unitPrice * item.quantity;
                        subtotal += totalPrice;

                        orderItems.push({
                            product: updatedProduct._id,
                            variantId: variant._id,
                            productName: updatedProduct.name,
                            size: variant.size,
                            sku: variant.sku,
                            image: updatedProduct.images?.[0] || undefined,
                            unitPrice,
                            quantity: item.quantity,
                            totalPrice
                        });
                    }

                    let discount = 0;
                    let couponReservationStatus = "None";

                    if (normalizedCoupon) {
                        const now = new Date();
                        const coupon = await Coupon.findOneAndUpdate(
                            {
                                code: normalizedCoupon,
                                isActive: true,
                                startDate: { $lte: now },
                                expiryDate: { $gt: now },
                                minimumOrderAmount: { $lte: subtotal },
                                $or: [
                                    { usageLimit: null },
                                    { $expr: { $lt: ["$usedCount", "$usageLimit"] } }
                                ]
                            },
                            { $inc: { usedCount: 1 } },
                            { session, returnDocument: "after" }
                        );

                        if (!coupon) {
                            throw new AppError(
                                "Coupon is invalid, expired, or usage limit reached",
                                400,
                                "COUPON_INVALID_OR_LIMIT_REACHED"
                            );
                        }

                        if (coupon.perUserLimit != null) {
                            const updatedUsage = await CouponUsage.findOneAndUpdate(
                                {
                                    coupon: coupon._id,
                                    user: req.userId,
                                    count: { $lt: coupon.perUserLimit }
                                },
                                { $inc: { count: 1 } },
                                { session, returnDocument: "after" }
                            );

                            if (!updatedUsage) {
                                const existingUsage = await CouponUsage.findOne({
                                    coupon: coupon._id,
                                    user: req.userId
                                }).session(session);

                                if (existingUsage) {
                                    throw new AppError(
                                        "You have already reached the usage limit for this coupon",
                                        409,
                                        "COUPON_LIMIT_REACHED"
                                    );
                                }

                                try {
                                    await CouponUsage.create(
                                        [{ coupon: coupon._id, user: req.userId, count: 1 }],
                                        { session }
                                    );
                                } catch (err) {
                                    if (err.code === 11000) {
                                        err.couponPerUserLimit = coupon.perUserLimit;
                                        err.isCouponUsageRace = true;
                                    }
                                    throw err;
                                }
                            }
                        }

                        discount = calculateCouponDiscount(coupon, subtotal);
                    }

                    const netMerchandise = Math.max(0, subtotal - discount);
                    const shippingCharge = netMerchandise >= freeShippingThreshold ? 0 : defaultShippingCharge;
                    const totalAmount = netMerchandise + shippingCharge;

                    if (totalAmount > 0 && totalAmount < 100 && paymentMethod === "Razorpay") {
                        throw new AppError(
                            "Razorpay requires a minimum payable amount of ₹1.00 (100 paise)",
                            400,
                            "AMOUNT_BELOW_GATEWAY_MINIMUM"
                        );
                    }

                    const isZeroTotal = totalAmount === 0;
                    if (normalizedCoupon) {
                        couponReservationStatus = isZeroTotal || paymentMethod === "COD" ? "Used" : "Reserved";
                    }

                    const orderPayload = {
                        orderNumber,
                        user: req.userId,
                        items: orderItems,
                        shippingAddress: normalizedAddress,
                        subtotal,
                        discount,
                        couponCode: normalizedCoupon || undefined,
                        couponReservationStatus,
                        shippingCharge,
                        totalAmount,
                        paymentMethod,
                        paymentStatus: isZeroTotal ? "Paid" : "Pending",
                        orderStatus: isZeroTotal || paymentMethod === "COD" ? "Confirmed" : "Pending",
                        paymentExpiresAt:
                            !isZeroTotal && paymentMethod === "Razorpay"
                                ? new Date(Date.now() + PAYMENT_WINDOW_MS)
                                : undefined,
                        paymentDetails: isZeroTotal
                            ? { provider: "ZeroTotal", status: "captured", paidAt: new Date() }
                            : paymentMethod === "COD"
                              ? { provider: "COD", status: "pending" }
                              : { provider: "Razorpay", orderCreationStatus: "NotCreated", status: "created" }
                    };

                    const [newOrder] = await Order.create([orderPayload], { session });

                    if (isZeroTotal || paymentMethod === "COD") {
                        await selectivelyClearCart(req.userId, orderItems, session);
                    }

                    return newOrder;
                });

                if (createdOrder.paymentMethod === "COD" || createdOrder.totalAmount === 0) {
                    void sendOrderConfirmationEmail({ order: createdOrder });
                }

                return sendSuccess(res, {
                    statusCode: 201,
                    message: "Order placed successfully",
                    data: { order: createdOrder }
                });
            } catch (error) {
                if (error.isCouponUsageRace) {
                    if (error.couponPerUserLimit === 1) {
                        throw new AppError(
                            "You have already reached the usage limit for this coupon",
                            409,
                            "COUPON_LIMIT_REACHED"
                        );
                    }
                    continue;
                }
                if (error.code === 11000 && paymentMethod === "Razorpay") {
                    // Partial unique index collision on { user: 1 } -> retry bounded loop
                    continue;
                }
                throw error;
            }
        }

        throw new AppError(
            "Concurrent checkout conflict detected. Please try again.",
            409,
            "CHECKOUT_CONFLICT_RETRY"
        );
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/orders
 */
const getMyOrders = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const filter = { user: req.userId };

        if (req.query.orderStatus !== undefined && req.query.orderStatus !== "") {
            filter.orderStatus = parseEnumParam(
                req.query.orderStatus,
                ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"],
                "orderStatus"
            );
        }

        const [orders, total, statusAgg] = await Promise.all([
            Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
            Order.countDocuments(filter),
            Order.aggregate([
                { $match: { user: req.userId } },
                { $group: { _id: "$orderStatus", count: { $sum: 1 } } }
            ])
        ]);

        const countsByStatus = new Map(statusAgg.map((row) => [row._id, row.count]));
        const inProgress = ["Pending", "Confirmed", "Processing", "Shipped"].reduce(
            (sum, s) => sum + (countsByStatus.get(s) || 0),
            0
        );
        const delivered = countsByStatus.get("Delivered") || 0;
        const cancelled = countsByStatus.get("Cancelled") || 0;
        const summaryTotal = Array.from(countsByStatus.values()).reduce((sum, c) => sum + c, 0);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Orders fetched successfully",
            data: {
                orders,
                summary: {
                    total: summaryTotal,
                    inProgress,
                    delivered,
                    cancelled
                }
            },
            meta: buildMeta(page, limit, total)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/orders/:orderNumber
 */
const getMyOrderByNumber = async (req, res, next) => {
    try {
        const lookup = String(req.params.orderNumber || "").trim();
        const query = mongoose.Types.ObjectId.isValid(lookup)
            ? { $or: [{ orderNumber: lookup }, { _id: lookup }] }
            : { orderNumber: lookup };
        const order = await Order.findOne(query).populate("items.product", "slug");
        if (!order) {
            throw new AppError("Order not found", 404, "NOT_FOUND");
        }

        if (!order.user.equals(req.userId)) {
            throw new AppError("Access denied for this order", 403, "FORBIDDEN");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Order fetched successfully",
            data: { order }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PATCH /api/orders/:orderNumber/cancel
 * Customer self-cancellation allowed only while Pending or Confirmed.
 */
const cancelMyOrder = async (req, res, next) => {
    try {
        const order = await Order.findOne({ orderNumber: String(req.params.orderNumber).trim() }).select("_id");
        if (!order) {
            throw new AppError("Order not found", 404, "NOT_FOUND");
        }

        const updatedOrder = await cancelOrderTransaction({
            orderId: order._id,
            userId: req.userId,
            allowedStatuses: ["Pending", "Confirmed"],
            reason: req.body?.reason || "Cancelled by customer"
        });

        void sendOrderStatusEmail({ order: updatedOrder });

        return sendSuccess(res, {
            statusCode: 200,
            message: "Order cancelled successfully",
            data: { order: updatedOrder }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/orders
 */
const adminListOrders = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const filter = {};

        if (req.query.orderStatus !== undefined && req.query.orderStatus !== "") {
            filter.orderStatus = parseEnumParam(
                req.query.orderStatus,
                ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"],
                "orderStatus"
            );
        }
        if (req.query.paymentStatus !== undefined && req.query.paymentStatus !== "") {
            filter.paymentStatus = parseEnumParam(
                req.query.paymentStatus,
                ["Pending", "Paid", "Failed", "Refunded"],
                "paymentStatus"
            );
        }
        if (req.query.paymentMethod !== undefined && req.query.paymentMethod !== "") {
            filter.paymentMethod = parseEnumParam(
                req.query.paymentMethod,
                ["COD", "Razorpay"],
                "paymentMethod"
            );
        }
        if (req.query.userId !== undefined && req.query.userId !== "") {
            const rawUserId = parseSingleString(req.query.userId, "userId");
            if (!mongoose.Types.ObjectId.isValid(rawUserId)) {
                throw new AppError("Invalid userId filter", 400, "INVALID_ID");
            }
            filter.user = rawUserId;
        }
        const searchStr = parseSingleString(req.query.search, "search");
        if (searchStr) {
            const regex = new RegExp(escapeRegex(searchStr), "i");
            filter.$or = [
                { orderNumber: regex },
                { "shippingAddress.fullName": regex },
                { "shippingAddress.phone": regex }
            ];
        }

        const [orders, total] = await Promise.all([
            Order.find(filter)
                .populate("user", "name email phone")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Order.countDocuments(filter)
        ]);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Orders fetched successfully",
            data: { orders },
            meta: buildMeta(page, limit, total)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/orders/:orderId
 */
const adminGetOrder = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(orderId)) {
            throw new AppError("Invalid orderId", 400, "INVALID_ID");
        }

        const order = await Order.findById(orderId).populate("user", "name email phone");
        if (!order) {
            throw new AppError("Order not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Order fetched successfully",
            data: { order }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PATCH /api/admin/orders/:orderId/status
 * Enforces strict orderStatus & paymentStatus allowlists and invokes shared cancelOrderTransaction.
 */
const adminUpdateOrderStatus = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        const { orderStatus, paymentStatus, reason } = req.body;

        if (!mongoose.Types.ObjectId.isValid(orderId)) {
            throw new AppError("Invalid orderId", 400, "INVALID_ID");
        }

        if (!orderStatus && !paymentStatus) {
            throw new AppError("orderStatus or paymentStatus is required", 400, "VALIDATION_ERROR");
        }

        const order = await Order.findById(orderId);
        if (!order) {
            throw new AppError("Order not found", 404, "NOT_FOUND");
        }

        if (paymentStatus !== undefined) {
            if (order.paymentMethod === "Razorpay" || paymentStatus === "Refunded") {
                throw new AppError(
                    "Manual paymentStatus overrides are forbidden for Razorpay orders or Refunded status",
                    403,
                    "FORBIDDEN_PAYMENT_OVERRIDE"
                );
            }

            if (order.paymentMethod === "COD") {
                if (paymentStatus !== "Paid" || order.paymentStatus !== "Pending" || order.orderStatus !== "Delivered") {
                    throw new AppError(
                        "COD orders can only be marked Paid after orderStatus is Delivered",
                        409,
                        "INVALID_PAYMENT_TRANSITION"
                    );
                }
            }
        }

        if (orderStatus === "Cancelled") {
            const cancelled = await cancelOrderTransaction({
                orderId,
                userId: null,
                allowedStatuses: ["Pending", "Confirmed", "Processing"],
                reason: reason || "Cancelled by administrator"
            });

            void sendOrderStatusEmail({ order: cancelled });

            return sendSuccess(res, {
                statusCode: 200,
                message: "Order cancelled successfully",
                data: { order: cancelled }
            });
        }

        const allowedTransitions = {
            Pending: ["Confirmed"],
            Confirmed: ["Processing"],
            Processing: ["Shipped"],
            Shipped: ["Delivered"]
        };

        const updateSet = {};

        if (orderStatus !== undefined) {
            const allowedNext = allowedTransitions[order.orderStatus] || [];
            if (!allowedNext.includes(orderStatus)) {
                throw new AppError(
                    `Invalid orderStatus transition from '${order.orderStatus}' to '${orderStatus}'`,
                    409,
                    "INVALID_ORDER_TRANSITION"
                );
            }

            if (order.paymentMethod === "Razorpay" && order.orderStatus === "Pending" && orderStatus === "Confirmed") {
                if (order.paymentStatus !== "Paid") {
                    throw new AppError(
                        "Razorpay orders cannot move to Confirmed before paymentStatus is Paid",
                        409,
                        "PAYMENT_REQUIRED"
                    );
                }
            }

            updateSet.orderStatus = orderStatus;
        }

        if (paymentStatus === "Paid" && order.paymentMethod === "COD") {
            updateSet.paymentStatus = "Paid";
            updateSet["paymentDetails.status"] = "paid_cod";
            updateSet["paymentDetails.paidAt"] = new Date();
        }

        const updatedOrder = await Order.findOneAndUpdate(
            {
                _id: orderId,
                orderStatus: order.orderStatus,
                paymentStatus: order.paymentStatus
            },
            { $set: updateSet },
            { returnDocument: "after" }
        );

        if (!updatedOrder) {
            throw new AppError("Order state changed concurrently. Please retry.", 409, "CONCURRENT_ORDER_UPDATE");
        }

        if (orderStatus !== undefined) {
            void sendOrderStatusEmail({ order: updatedOrder });
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Order status updated successfully",
            data: { order: updatedOrder }
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    checkout,
    getMyOrders,
    getMyOrderByNumber,
    cancelMyOrder,
    adminListOrders,
    adminGetOrder,
    adminUpdateOrderStatus
};
