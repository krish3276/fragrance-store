const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const {
    sanitizeInPlace,
    parseSanitizedQuery,
    sanitizeMiddleware
} = require("../Middleware/sanitizeMiddleware");

describe("AUD-BE-01: Express 5 sanitized simple query parser (real HTTP)", () => {
    let server;
    let baseUrl;

    before(async () => {
        const testApp = express();
        testApp.set("query parser", parseSanitizedQuery);
        testApp.use(express.json());
        testApp.use(sanitizeMiddleware);
        testApp.get("/probe", (req, res) => {
            res.json({ query: req.query });
        });

        await new Promise((resolve) => {
            server = testApp.listen(0, () => {
                baseUrl = `http://127.0.0.1:${server.address().port}`;
                resolve();
            });
        });
    });

    after(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
    });

    const fetchQuery = async (qs) => {
        const res = await fetch(`${baseUrl}/probe${qs}`);
        assert.equal(res.status, 200);
        const body = await res.json();
        return body.query;
    };

    it("1. preserves normal parameters (search, page, limit, sort, isActive)", async () => {
        const q = await fetchQuery("?search=oud&page=2&limit=12&sort=price_asc&isActive=true");
        assert.deepEqual(q, {
            search: "oud",
            page: "2",
            limit: "12",
            sort: "price_asc",
            isActive: "true"
        });
    });

    it("2. preserves repeated parameters as arrays", async () => {
        const q = await fetchQuery("?role=admin&role=customer");
        assert.deepEqual(q, { role: ["admin", "customer"] });
    });

    it("3. strips top-level MongoDB operator keys ($where, $ne, $gt)", async () => {
        const q = await fetchQuery("?%24where=1&%24ne=x&%24gt=0&search=amber");
        assert.deepEqual(q, { search: "amber" });
    });

    it("4. strips dotted keys (a.b, user.role)", async () => {
        const q = await fetchQuery("?a.b=1&user.role=admin&page=1");
        assert.deepEqual(q, { page: "1" });
    });

    it("5. strips prototype-related keys (__proto__, constructor, prototype) and keeps Object.prototype unpolluted", async () => {
        const q = await fetchQuery("?__proto__=x&constructor=y&prototype=z&safe=ok");
        assert.deepEqual(q, { safe: "ok" });
        assert.equal(Object.prototype.polluted, undefined);
        assert.equal(({}).constructor, Object);
    });

    it("6. keeps bracket-style input flat (never nested operator objects) under simple parser", async () => {
        const q = await fetchQuery("?search[%24ne]=oud&filter[price][%24gt]=100");
        assert.equal(typeof q["search[$ne]"], "string");
        assert.equal(q["search[$ne]"], "oud");
        assert.equal(typeof q["filter[price][$gt]"], "string");
        assert.equal(q["filter[price][$gt]"], "100");
        assert.equal(q.search, undefined);
        assert.equal(q.filter, undefined);
    });

    it("7. recursively sanitizes nested objects via sanitizeInPlace helper", () => {
        const payload = {
            email: { $ne: "" },
            nested: { "user.role": "admin", safe: "ok", $gt: 0 },
            items: [{ $where: "1==1", name: "Oud" }]
        };
        sanitizeInPlace(payload);
        assert.deepEqual(payload, {
            email: {},
            nested: { safe: "ok" },
            items: [{ name: "Oud" }]
        });
    });

    it("8. confirms Object.prototype remains unpolluted after sanitizeInPlace on JSON-parsed __proto__", () => {
        const malicious = JSON.parse('{"__proto__":{"polluted":"yes"},"ok":true}');
        sanitizeInPlace(malicious);
        assert.equal(malicious.ok, true);
        assert.equal(({}).polluted, undefined);
        assert.equal(Object.prototype.polluted, undefined);
    });

    it("9. strips URL-encoded __proto__, constructor, and prototype keys over real HTTP while preserving safe params", async () => {
        const qs = "?%5F%5Fproto%5F%5F=polluted&%63onstructor=bad&%70rototype=bad&safe=ok";
        const q = await fetchQuery(qs);

        for (const blocked of ["__proto__", "constructor", "prototype"]) {
            assert.equal(Object.prototype.hasOwnProperty.call(q, blocked), false);
            assert.equal(Object.keys(q).includes(blocked), false);
        }
        assert.deepEqual(q, { safe: "ok" });
        assert.equal(Object.prototype.polluted, undefined);
        assert.equal(({}).polluted, undefined);
        assert.equal(({}).constructor, Object);
    });
});
