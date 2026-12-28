const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

let capturedAwaitingQuery = null;
let capturedAggPipelines = [];
const sampleOrders = [
    { orderNumber: "ORD-COD-PEND", orderStatus: "Pending", paymentMethod: "COD", paymentStatus: "Pending" },
    { orderNumber: "ORD-COD-SHIP", orderStatus: "Shipped", paymentMethod: "COD", paymentStatus: "Pending" },
    { orderNumber: "ORD-RZP-UNPAID", orderStatus: "Pending", paymentMethod: "Razorpay", paymentStatus: "Pending" },
    { orderNumber: "ORD-RZP-FAILED", orderStatus: "Pending", paymentMethod: "Razorpay", paymentStatus: "Failed" },
    { orderNumber: "ORD-RZP-PAID", orderStatus: "Pending", paymentMethod: "Razorpay", paymentStatus: "Paid" },
    { orderNumber: "ORD-CONF", orderStatus: "Confirmed", paymentMethod: "Razorpay", paymentStatus: "Paid" },
    { orderNumber: "ORD-PROC", orderStatus: "Processing", paymentMethod: "COD", paymentStatus: "Pending" },
    { orderNumber: "ORD-CANC", orderStatus: "Cancelled", paymentMethod: "COD", paymentStatus: "Failed" },
    { orderNumber: "ORD-REFUNDED", orderStatus: "Cancelled", paymentMethod: "Razorpay", paymentStatus: "Refunded" }
];

const matchesOptionAMatch = (doc, match) => {
    if (match.orderStatus?.$ne && doc.orderStatus === match.orderStatus.$ne) return false;
    if (match.$or) {
        const ok = match.$or.some(
            (sub) =>
                (sub.paymentMethod && doc.paymentMethod === sub.paymentMethod) ||
                (sub.paymentStatus && doc.paymentStatus === sub.paymentStatus)
        );
        if (!ok) return false;
    }
    return true;
};

const matchesAwaitingQuery = (doc, query) =>
    query.$or.some((branch) => {
        if (branch.orderStatus?.$in) {
            return branch.orderStatus.$in.includes(doc.orderStatus);
        }
        return (
            doc.orderStatus === branch.orderStatus &&
            branch.$or.some(
                (sub) =>
                    (sub.paymentMethod && doc.paymentMethod === sub.paymentMethod) ||
                    (sub.paymentStatus && doc.paymentStatus === sub.paymentStatus)
            )
        );
    });

const mockModule = (relPath, exports) => {
    const resolved = require.resolve(path.join(__dirname, relPath));
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

mockModule("../Models/order.js", {
    aggregate: async (pipeline) => {
        capturedAggPipelines.push(pipeline);
        return [];
    },
    countDocuments: async (query) => {
        capturedAwaitingQuery = query;
        return sampleOrders.filter((doc) => matchesAwaitingQuery(doc, query)).length;
    },
    find: () => ({
        populate: () => ({
            select: () => ({
                sort: () => ({
                    limit: async () => sampleOrders
                })
            })
        })
    })
});
mockModule("../Models/paymentAnomaly.js", { aggregate: async () => [] });
mockModule("../Models/user.js", { countDocuments: async () => 5 });
mockModule("../Models/product.js", { countDocuments: async () => 10, aggregate: async () => [] });
mockModule("../Models/wishlist.js", { aggregate: async () => [] });

const { getDashboardStats, getDashboardAnalytics } = require("../Controllers/dashboardController");

describe("getDashboardStats ordersAwaitingDispatch (mocked)", () => {
    beforeEach(() => {
        capturedAwaitingQuery = null;
        capturedAggPipelines = [];
    });

    it("counts Confirmed, Processing, COD Pending, and Razorpay Pending Paid, excluding Razorpay Pending unpaid", async () => {
        let statusCode = null;
        let body = null;
        const req = { query: {} };
        const res = {
            status: (code) => {
                statusCode = code;
                return res;
            },
            json: (payload) => {
                body = payload;
                return res;
            }
        };

        await getDashboardStats(req, res, (err) => {
            throw err;
        });

        assert.equal(statusCode, 200);
        assert.deepEqual(capturedAwaitingQuery, {
            $or: [
                { orderStatus: { $in: ["Confirmed", "Processing"] } },
                {
                    orderStatus: "Pending",
                    $or: [{ paymentMethod: "COD" }, { paymentStatus: "Paid" }]
                }
            ]
        });
        assert.equal(body.data.ordersAwaitingDispatch, 4);
    });
});

describe("getDashboardAnalytics Option A placed-sales rule (mocked)", () => {
    beforeEach(() => {
        capturedAggPipelines = [];
    });

    it("applies orderStatus != Cancelled AND (COD OR Paid) to all 7 Order aggregations including customerOrderStats", async () => {
        let statusCode = null;
        const req = { query: { days: "30" } };
        const res = {
            status: (code) => {
                statusCode = code;
                return res;
            },
            json: () => res
        };

        await getDashboardAnalytics(req, res, (err) => {
            throw err;
        });

        assert.equal(statusCode, 200);
        assert.equal(capturedAggPipelines.length, 7);

        for (const pipeline of capturedAggPipelines) {
            const matchStage = pipeline[0]?.$match;
            assert.ok(matchStage, "First aggregation stage must be $match");
            assert.deepEqual(matchStage.orderStatus, { $ne: "Cancelled" });
            assert.deepEqual(matchStage.$or, [{ paymentMethod: "COD" }, { paymentStatus: "Paid" }]);

            const included = sampleOrders
                .filter((doc) => matchesOptionAMatch(doc, matchStage))
                .map((d) => d.orderNumber);

            assert.ok(included.includes("ORD-COD-PEND"), "COD Pending must be included");
            assert.ok(included.includes("ORD-COD-SHIP"), "COD Shipped must be included");
            assert.ok(included.includes("ORD-RZP-PAID"), "Razorpay Paid must be included");
            assert.ok(!included.includes("ORD-RZP-UNPAID"), "Razorpay unpaid must be excluded");
            assert.ok(!included.includes("ORD-RZP-FAILED"), "Razorpay failed must be excluded");
            assert.ok(!included.includes("ORD-CANC"), "Cancelled must be excluded");
            assert.ok(!included.includes("ORD-REFUNDED"), "Refunded must be excluded");
        }
    });
});
