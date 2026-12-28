const Order = require("../Models/order");
const PaymentAnomaly = require("../Models/paymentAnomaly");
const User = require("../Models/user");
const Product = require("../Models/product");
const Wishlist = require("../Models/wishlist");
const AppError = require("../utils/AppError");
const { sendSuccess } = require("../utils/apiResponse");

/**
 * GET /api/admin/dashboard/stats
 * Aggregates INR revenue/refunds/net, nonInrAnomalies separately by currency,
 * order counts by status, customer/product counts, low-stock variants, and recent orders.
 */
const getDashboardStats = async (req, res, next) => {
    try {
        const rawThreshold =
            req.query.lowStockThreshold === undefined ? 5 : Number(req.query.lowStockThreshold);

        if (!Number.isInteger(rawThreshold) || rawThreshold < 0) {
            throw new AppError("lowStockThreshold must be a non-negative integer", 400, "VALIDATION_ERROR");
        }

        const [
            orderRevenueStats,
            orderRefundStats,
            inrAnomalyStats,
            nonInrAnomalies,
            orderStatusGroups,
            ordersAwaitingDispatch,
            totalCustomers,
            totalProducts,
            lowStockVariants,
            recentOrders
        ] = await Promise.all([
            Order.aggregate([
                { $match: { paymentStatus: { $in: ["Paid", "Refunded"] } } },
                { $group: { _id: null, total: { $sum: "$totalAmount" } } }
            ]),
            Order.aggregate([
                { $match: { "paymentDetails.refundStatus": "Processed" } },
                { $group: { _id: null, total: { $sum: "$paymentDetails.refundAmount" } } }
            ]),
            PaymentAnomaly.aggregate([
                { $match: { currency: "INR" } },
                {
                    $group: {
                        _id: null,
                        totalCaptured: { $sum: "$capturedAmount" },
                        totalRefunded: {
                            $sum: {
                                $cond: [{ $eq: ["$refundStatus", "Processed"] }, "$capturedAmount", 0]
                            }
                        }
                    }
                }
            ]),
            PaymentAnomaly.aggregate([
                { $match: { currency: { $ne: "INR" } } },
                {
                    $group: {
                        _id: "$currency",
                        count: { $sum: 1 },
                        totalCaptured: { $sum: "$capturedAmount" },
                        totalRefunded: {
                            $sum: {
                                $cond: [{ $eq: ["$refundStatus", "Processed"] }, "$capturedAmount", 0]
                            }
                        }
                    }
                },
                {
                    $project: {
                        _id: 0,
                        currency: "$_id",
                        count: 1,
                        totalCaptured: 1,
                        totalRefunded: 1
                    }
                },
                { $sort: { currency: 1 } }
            ]),
            Order.aggregate([
                { $group: { _id: "$orderStatus", count: { $sum: 1 } } }
            ]),
            Order.countDocuments({
                $or: [
                    { orderStatus: { $in: ["Confirmed", "Processing"] } },
                    {
                        orderStatus: "Pending",
                        $or: [{ paymentMethod: "COD" }, { paymentStatus: "Paid" }]
                    }
                ]
            }),
            User.countDocuments({ role: "customer" }),
            Product.countDocuments({ isActive: true }),
            Product.aggregate([
                { $match: { isActive: true } },
                { $unwind: "$variants" },
                { $match: { "variants.stock": { $lte: rawThreshold } } },
                {
                    $project: {
                        _id: 0,
                        productId: "$_id",
                        name: 1,
                        slug: 1,
                        variantId: "$variants._id",
                        size: "$variants.size",
                        sku: "$variants.sku",
                        stock: "$variants.stock"
                    }
                },
                { $sort: { stock: 1, name: 1 } },
                { $limit: 50 }
            ]),
            Order.find()
                .populate("user", "name email")
                .select("orderNumber user totalAmount paymentMethod paymentStatus orderStatus createdAt")
                .sort({ createdAt: -1 })
                .limit(10)
        ]);

        const orderCaptured = orderRevenueStats[0]?.total || 0;
        const inrAnomalyCaptured = inrAnomalyStats[0]?.totalCaptured || 0;
        const grossCapturedRevenue = orderCaptured + inrAnomalyCaptured;

        const orderRefunded = orderRefundStats[0]?.total || 0;
        const inrAnomalyRefunded = inrAnomalyStats[0]?.totalRefunded || 0;
        const totalRefunded = orderRefunded + inrAnomalyRefunded;

        const netRevenue = grossCapturedRevenue - totalRefunded;

        const ordersByStatus = {};
        for (const group of orderStatusGroups) {
            ordersByStatus[group._id] = group.count;
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Dashboard stats fetched successfully",
            data: {
                grossCapturedRevenue,
                totalRefunded,
                netRevenue,
                nonInrAnomalies,
                ordersByStatus,
                ordersAwaitingDispatch,
                totalCustomers,
                totalProducts,
                lowStockVariants,
                recentOrders
            }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/dashboard/analytics?days=30
 * Aggregates sales trends, hot/best-selling products, top cities,
 * new vs repeat customer split, payment method split, coupon performance, and wishlist demand.
 */
const getDashboardAnalytics = async (req, res, next) => {
    try {
        const allowedDays = [7, 30, 90, 365];
        const days = req.query.days === undefined ? 30 : Number(req.query.days);
        if (!allowedDays.includes(days)) {
            throw new AppError("days must be one of 7, 30, 90, or 365", 400, "VALIDATION_ERROR");
        }

        const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        const validOrderMatch = {
            orderStatus: { $ne: "Cancelled" },
            $or: [{ paymentMethod: "COD" }, { paymentStatus: "Paid" }]
        };
        const periodMatch = {
            ...validOrderMatch,
            createdAt: { $gte: startDate }
        };

        const [
            summaryAgg,
            revenueTrend,
            paymentMethodSplit,
            topCities,
            hotProducts,
            couponPerformance,
            customerOrderStats,
            mostWishlisted
        ] = await Promise.all([
            Order.aggregate([
                { $match: periodMatch },
                {
                    $group: {
                        _id: null,
                        totalOrders: { $sum: 1 },
                        totalRevenue: { $sum: "$totalAmount" },
                        totalUnits: { $sum: { $sum: "$items.quantity" } }
                    }
                }
            ]),
            Order.aggregate([
                { $match: periodMatch },
                {
                    $group: {
                        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
                        orders: { $sum: 1 },
                        revenue: { $sum: "$totalAmount" }
                    }
                },
                { $project: { _id: 0, date: "$_id", orders: 1, revenue: 1 } },
                { $sort: { date: 1 } }
            ]),
            Order.aggregate([
                { $match: periodMatch },
                {
                    $group: {
                        _id: "$paymentMethod",
                        orders: { $sum: 1 },
                        revenue: { $sum: "$totalAmount" }
                    }
                },
                { $project: { _id: 0, method: "$_id", orders: 1, revenue: 1 } },
                { $sort: { orders: -1 } }
            ]),
            Order.aggregate([
                { $match: { ...periodMatch, "shippingAddress.city": { $exists: true, $ne: "" } } },
                {
                    $group: {
                        _id: { $trim: { input: "$shippingAddress.city" } },
                        orders: { $sum: 1 },
                        revenue: { $sum: "$totalAmount" }
                    }
                },
                { $project: { _id: 0, city: "$_id", orders: 1, revenue: 1 } },
                { $sort: { revenue: -1, orders: -1 } },
                { $limit: 6 }
            ]),
            Order.aggregate([
                { $match: periodMatch },
                { $unwind: "$items" },
                {
                    $group: {
                        _id: {
                            product: "$items.product",
                            productName: "$items.productName",
                            size: "$items.size"
                        },
                        unitsSold: { $sum: "$items.quantity" },
                        revenue: { $sum: "$items.totalPrice" },
                        orderCount: { $sum: 1 }
                    }
                },
                {
                    $project: {
                        _id: 0,
                        productId: "$_id.product",
                        productName: "$_id.productName",
                        size: "$_id.size",
                        unitsSold: 1,
                        revenue: 1,
                        orderCount: 1
                    }
                },
                { $sort: { unitsSold: -1, revenue: -1 } },
                { $limit: 10 }
            ]),
            Order.aggregate([
                { $match: { ...periodMatch, couponCode: { $exists: true, $nin: [null, ""] } } },
                {
                    $group: {
                        _id: "$couponCode",
                        uses: { $sum: 1 },
                        totalDiscount: { $sum: "$discount" },
                        revenue: { $sum: "$totalAmount" }
                    }
                },
                { $project: { _id: 0, code: "$_id", uses: 1, totalDiscount: 1, revenue: 1 } },
                { $sort: { uses: -1, revenue: -1 } },
                { $limit: 8 }
            ]),
            Order.aggregate([
                { $match: validOrderMatch },
                {
                    $group: {
                        _id: "$user",
                        lifetimeOrders: { $sum: 1 },
                        periodOrders: {
                            $sum: { $cond: [{ $gte: ["$createdAt", startDate] }, 1, 0] }
                        },
                        periodRevenue: {
                            $sum: { $cond: [{ $gte: ["$createdAt", startDate] }, "$totalAmount", 0] }
                        }
                    }
                },
                { $match: { periodOrders: { $gt: 0 } } }
            ]),
            Wishlist.aggregate([
                { $unwind: "$products" },
                { $group: { _id: "$products", wishlistCount: { $sum: 1 } } },
                { $sort: { wishlistCount: -1 } },
                { $limit: 6 },
                {
                    $lookup: {
                        from: "products",
                        localField: "_id",
                        foreignField: "_id",
                        as: "product"
                    }
                },
                { $unwind: "$product" },
                {
                    $project: {
                        _id: 0,
                        productId: "$product._id",
                        name: "$product.name",
                        slug: "$product.slug",
                        fragranceFamily: "$product.fragranceFamily",
                        wishlistCount: 1
                    }
                }
            ])
        ]);

        const summary = summaryAgg[0] || { totalOrders: 0, totalRevenue: 0, totalUnits: 0 };
        const avgOrderValue =
            summary.totalOrders > 0 ? Math.round(summary.totalRevenue / summary.totalOrders) : 0;

        const customerSplit = {
            newCustomers: { customers: 0, orders: 0, revenue: 0 },
            repeatCustomers: { customers: 0, orders: 0, revenue: 0 }
        };
        for (const c of customerOrderStats) {
            const bucket =
                c.lifetimeOrders > 1 ? customerSplit.repeatCustomers : customerSplit.newCustomers;
            bucket.customers += 1;
            bucket.orders += c.periodOrders;
            bucket.revenue += c.periodRevenue;
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Analytics fetched successfully",
            data: {
                days,
                summary: {
                    totalOrders: summary.totalOrders,
                    totalRevenue: summary.totalRevenue,
                    totalUnits: summary.totalUnits,
                    avgOrderValue
                },
                revenueTrend,
                paymentMethodSplit,
                topCities,
                customerSplit,
                hotProducts,
                couponPerformance,
                mostWishlisted
            }
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = { getDashboardStats, getDashboardAnalytics };
