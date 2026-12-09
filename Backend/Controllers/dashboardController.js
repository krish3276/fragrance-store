const Order = require("../Models/order");
const PaymentAnomaly = require("../Models/paymentAnomaly");
const User = require("../Models/user");
const Product = require("../Models/product");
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

module.exports = { getDashboardStats };
