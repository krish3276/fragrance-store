const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

let lastCouponFilter = null;
let lastReviewFilter = null;
let lastSubscriberFilter = null;
let dbQueryCount = 0;

const mockModule = (relPath, exports) => {
    const resolved = require.resolve(path.join(__dirname, relPath));
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

const makeChain = (rows) => {
    const chain = {
        populate: () => chain,
        select: () => chain,
        sort: () => chain,
        skip: () => chain,
        limit: async () => rows
    };
    return chain;
};

mockModule("../Models/coupon.js", {
    find: (filter) => {
        dbQueryCount += 1;
        lastCouponFilter = filter;
        return makeChain([]);
    },
    countDocuments: async () => 0
});

mockModule("../Models/review.js", {
    find: (filter) => {
        dbQueryCount += 1;
        lastReviewFilter = filter;
        return makeChain([]);
    },
    countDocuments: async () => 0
});

mockModule("../Models/newsletterSubscriber.js", {
    find: (filter) => {
        dbQueryCount += 1;
        lastSubscriberFilter = filter;
        return makeChain([]);
    },
    countDocuments: async () => 0
});

const { adminListCoupons } = require("../Controllers/couponController");
const { adminListReviews } = require("../Controllers/reviewController");
const { adminListSubscribers } = require("../Controllers/storefrontController");

const runHandler = async (handler, query) => {
    let statusCode = null;
    let body = null;
    let nextError = null;
    const req = { query };
    const res = {
        status(code) {
            statusCode = code;
            return res;
        },
        json(payload) {
            body = payload;
            return res;
        }
    };
    const next = (err) => {
        nextError = err;
    };
    await handler(req, res, next);
    return { statusCode, body, nextError };
};

const targets = [
    {
        name: "GET /api/admin/coupons (adminListCoupons)",
        handler: adminListCoupons,
        param: "isActive",
        getFilter: () => lastCouponFilter
    },
    {
        name: "GET /api/admin/reviews (adminListReviews)",
        handler: adminListReviews,
        param: "isApproved",
        getFilter: () => lastReviewFilter
    },
    {
        name: "GET /api/admin/newsletter (adminListSubscribers)",
        handler: adminListSubscribers,
        param: "isSubscribed",
        getFilter: () => lastSubscriberFilter
    }
];

describe("AUD-BE-08: Boolean query parameter validation across affected admin endpoints", () => {
    beforeEach(() => {
        lastCouponFilter = null;
        lastReviewFilter = null;
        lastSubscriberFilter = null;
        dbQueryCount = 0;
    });

    for (const target of targets) {
        describe(`${target.name} — ${target.param}`, () => {
            it("accepts 'true' and 'false' and trimmed variants", async () => {
                const resTrue = await runHandler(target.handler, { [target.param]: "true" });
                assert.equal(resTrue.statusCode, 200);
                assert.equal(resTrue.nextError, null);
                assert.strictEqual(target.getFilter()[target.param], true);

                const resFalse = await runHandler(target.handler, { [target.param]: "false" });
                assert.equal(resFalse.statusCode, 200);
                assert.equal(resFalse.nextError, null);
                assert.strictEqual(target.getFilter()[target.param], false);

                const resTrimTrue = await runHandler(target.handler, { [target.param]: " true " });
                assert.equal(resTrimTrue.statusCode, 200);
                assert.strictEqual(target.getFilter()[target.param], true);

                const resTrimFalse = await runHandler(target.handler, { [target.param]: " false " });
                assert.equal(resTrimFalse.statusCode, 200);
                assert.strictEqual(target.getFilter()[target.param], false);
            });

            it("omits filter when parameter is missing or empty string", async () => {
                const resMissing = await runHandler(target.handler, {});
                assert.equal(resMissing.statusCode, 200);
                assert.equal(resMissing.nextError, null);
                assert.equal(Object.prototype.hasOwnProperty.call(target.getFilter(), target.param), false);

                const resEmpty = await runHandler(target.handler, { [target.param]: "" });
                assert.equal(resEmpty.statusCode, 200);
                assert.equal(resEmpty.nextError, null);
                assert.equal(Object.prototype.hasOwnProperty.call(target.getFilter(), target.param), false);
            });

            it("rejects invalid values with HTTP 400 VALIDATION_ERROR without querying DB", async () => {
                const invalidValues = ["invalid", "yes", "no", "1", "0", "TRUE", "False", ["true", "false"]];
                for (const badVal of invalidValues) {
                    const beforeCount = dbQueryCount;
                    const res = await runHandler(target.handler, { [target.param]: badVal });
                    assert.equal(res.statusCode, null);
                    assert.ok(res.nextError, `Expected error for ${JSON.stringify(badVal)}`);
                    assert.equal(res.nextError.statusCode, 400);
                    assert.equal(res.nextError.errorCode, "VALIDATION_ERROR");
                    assert.equal(dbQueryCount, beforeCount, `DB should not be queried for ${JSON.stringify(badVal)}`);
                }
            });
        });
    }
});
