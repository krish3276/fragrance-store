require("dotenv").config();
const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const mongoose = require("mongoose");

process.env.NODE_ENV = "test";
delete process.env.SMTP_HOST;
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;

const sentEmails = [];
const mockModule = (relPath, exports) => {
    const resolved = require.resolve(path.join(__dirname, relPath));
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

mockModule("../utils/email.js", {
    validateEmailWithMx: async (email) => String(email || "").trim().toLowerCase(),
    sendEmail: async (payload) => {
        sentEmails.push(payload);
        return { mocked: true };
    }
});

const NewsletterSubscriber = require("../Models/newsletterSubscriber");
const {
    subscribeNewsletter,
    unsubscribeNewsletter
} = require("../Controllers/storefrontController");

const invokeHandler = async (handler, req) => {
    let statusCode = null;
    let body = null;
    let nextCalled = false;
    let nextError = null;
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
        nextCalled = true;
        nextError = err;
    };
    await handler(req, res, next);
    return { statusCode, body, nextCalled, nextError };
};

const flushAsync = () => new Promise((resolve) => setTimeout(resolve, 30));

const TEST_EMAILS = [
    "race-new@example.com",
    "race-resub@example.com",
    "already-active@example.com"
];

const getDatabaseNameFromUri = (uri) => {
    const parsed = new URL(uri);
    const dbName = parsed.pathname.replace(/^\//, "");
    return decodeURIComponent(dbName);
};

const cleanupTestSubscribers = () =>
    NewsletterSubscriber.deleteMany({ email: { $in: TEST_EMAILS } });

describe("AUD-BE-07 Stage 1: Real MongoDB concurrency verification (TEST_MONGO_URI)", () => {
    before(async () => {
        const testUri = process.env.TEST_MONGO_URI;
        assert.ok(testUri, "TEST_MONGO_URI must be defined in Backend/.env");
        assert.notEqual(testUri, process.env.MONGO_URI, "TEST_MONGO_URI must differ from MONGO_URI");

        const dbName = getDatabaseNameFromUri(testUri);
        assert.equal(
            dbName,
            "perfume_store_test",
            `TEST_MONGO_URI database must be exactly "perfume_store_test" (got "${dbName || "<missing>"}")`
        );

        await mongoose.connect(testUri);
        assert.equal(mongoose.connection.name, "perfume_store_test");

        // Non-destructive index verification: never call syncIndexes() on the shared test database.
        const existingIndexes = await NewsletterSubscriber.collection.indexes().catch((err) => {
            if (err?.codeName === "NamespaceNotFound" || err?.code === 26) return [];
            throw err;
        });
        const hasUniqueEmailIndex = existingIndexes.some(
            (idx) =>
                idx.unique === true &&
                idx.key &&
                Object.keys(idx.key).length === 1 &&
                idx.key.email === 1
        );
        if (!hasUniqueEmailIndex) {
            await NewsletterSubscriber.createIndexes();
        }
        const verifiedIndexes = await NewsletterSubscriber.collection.indexes();
        assert.ok(
            verifiedIndexes.some(
                (idx) =>
                    idx.unique === true &&
                    idx.key &&
                    Object.keys(idx.key).length === 1 &&
                    idx.key.email === 1
            ),
            "Required unique { email: 1 } index must exist on newsletter_subscribers"
        );

        await cleanupTestSubscribers();
    });

    beforeEach(async () => {
        sentEmails.length = 0;
        await cleanupTestSubscribers();
    });

    after(async () => {
        if (mongoose.connection.readyState === 1 && mongoose.connection.name === "perfume_store_test") {
            await cleanupTestSubscribers();
        }
        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
        }
    });

    it("handles 8 concurrent first-time subscriptions with 1 DB doc and exactly 1 welcome email", async () => {
        const email = TEST_EMAILS[0];
        const results = await Promise.all(
            Array.from({ length: 8 }, () =>
                invokeHandler(subscribeNewsletter, { body: { email } })
            )
        );
        await flushAsync();

        for (const r of results) {
            assert.equal(r.statusCode, 201);
            assert.equal(r.nextCalled, false);
            assert.equal(r.body.message, "Subscribed to newsletter successfully");
        }

        const docs = await NewsletterSubscriber.find({ email }).select("+unsubscribeTokenHash");
        assert.equal(docs.length, 1, "Expected exactly 1 subscriber document");
        assert.equal(docs[0].isSubscribed, true);
        assert.equal(sentEmails.length, 1, "Expected exactly 1 welcome email");

        // Verify the winning email's raw token matches the stored hash and unsubscribes cleanly
        const rawToken = sentEmails[0].text.match(/\?token=([0-9a-f]{64})/)[1];
        const expectedHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        assert.equal(docs[0].unsubscribeTokenHash, expectedHash);

        const unsubRes = await invokeHandler(unsubscribeNewsletter, { body: { token: rawToken } });
        assert.equal(unsubRes.statusCode, 200);
    });

    it("handles 8 concurrent re-subscriptions of an unsubscribed user with 1 token rotation and 1 welcome email", async () => {
        const email = TEST_EMAILS[1];
        const oldTokenHash = crypto.createHash("sha256").update("old-token").digest("hex");
        await NewsletterSubscriber.create({
            email,
            isSubscribed: false,
            unsubscribeTokenHash: oldTokenHash,
            subscribedAt: new Date("2025-01-01T00:00:00.000Z")
        });

        const results = await Promise.all(
            Array.from({ length: 8 }, () =>
                invokeHandler(subscribeNewsletter, { body: { email } })
            )
        );
        await flushAsync();

        for (const r of results) {
            assert.equal(r.statusCode, 201);
            assert.equal(r.nextCalled, false);
            assert.equal(r.body.message, "Subscribed to newsletter successfully");
        }

        const docs = await NewsletterSubscriber.find({ email }).select("+unsubscribeTokenHash");
        assert.equal(docs.length, 1);
        assert.equal(docs[0].isSubscribed, true);
        assert.notEqual(docs[0].unsubscribeTokenHash, oldTokenHash);
        assert.equal(sentEmails.length, 1, "Expected exactly 1 welcome email on concurrent re-subscription");

        const rawToken = sentEmails[0].text.match(/\?token=([0-9a-f]{64})/)[1];
        const expectedHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        assert.equal(docs[0].unsubscribeTokenHash, expectedHash);
    });

    it("preserves unsubscribeTokenHash and subscribedAt when already active under repeated requests", async () => {
        const email = TEST_EMAILS[2];
        const initialDate = new Date("2026-01-15T12:00:00.000Z");
        const initialHash = crypto.createHash("sha256").update("keep-this-token").digest("hex");
        await NewsletterSubscriber.create({
            email,
            isSubscribed: true,
            unsubscribeTokenHash: initialHash,
            subscribedAt: initialDate
        });

        const results = await Promise.all(
            Array.from({ length: 5 }, () =>
                invokeHandler(subscribeNewsletter, { body: { email } })
            )
        );
        await flushAsync();

        for (const r of results) {
            assert.equal(r.statusCode, 201);
            assert.equal(r.nextCalled, false);
        }

        const doc = await NewsletterSubscriber.findOne({ email }).select("+unsubscribeTokenHash");
        assert.equal(doc.unsubscribeTokenHash, initialHash);
        assert.equal(doc.subscribedAt.getTime(), initialDate.getTime());
        assert.equal(sentEmails.length, 0);
    });
});
