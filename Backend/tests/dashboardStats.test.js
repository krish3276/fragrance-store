const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

let capturedAwaitingQuery = null;
const sampleOrders = [
    { orderNumber: "ORD-COD-PEND", orderStatus: "Pending", paymentMethod: "COD", paymentStatus: "Pending" },
    { orderNumber: "ORD-RZP-UNPAID", orderStatus: "Pending", paymentMethod: "Razorpay", paymentStatus: "Pending" },
    { orderNumber: "ORD-RZP-PAID", orderStatus: "Pending", paymentMethod: "Razorpay", paymentStatus: "Paid" },
    { orderNumber: "ORD-CONF", orderStatus: "Confirmed", paymentMethod: "Razorpay", paymentStatus: "Paid" },
    { orderNumber: "ORD-PROC", orderStatus: "Processing", paymentMethod: "COD", paymentStatus: "Pending" },
    { orderNumber: "ORD-CANC", orderStatus: "Cancelled", paymentMethod: "COD", paymentStatus: "Failed" }
];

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
    aggregate: async () => [],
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

const { getDashboardStats } = require("../Controllers/dashboardController");

describe("getDashboardStats ordersAwaitingDispatch (mocked)", () => {
    beforeEach(() => {
        capturedAwaitingQuery = null;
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
