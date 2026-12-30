const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");

const AppError = require("../utils/AppError");

// In-memory store simulating atomic { email, isSubscribed: false } + upsert + unique email index
let subscribers = new Map();
let findOneAndUpdateOverride = null;
let validateEmailBehavior = async (email) => {
    const normalized = String(email || "").trim().toLowerCase();
    if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(normalized)) {
        throw new AppError("Please provide a valid email address", 400, "VALIDATION_ERROR");
    }
    return normalized;
};
let frontendUrlBehavior = () => "https://aurelia.example";
let sendEmailBehavior = async () => ({ messageId: "mock-id" });
let sentPayloads = [];
let dbWriteCalls = 0;

const mockModule = (relPath, exports) => {
    const resolved = require.resolve(path.join(__dirname, relPath));
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

mockModule("../Models/newsletterSubscriber.js", {
    findOneAndUpdate: async (filter, update, options) => {
        dbWriteCalls += 1;
        if (findOneAndUpdateOverride) {
            return findOneAndUpdateOverride(filter, update, options);
        }

        // Handle unsubscribeNewsletter pattern: { unsubscribeTokenHash, isSubscribed: true }
        if (filter.unsubscribeTokenHash && filter.isSubscribed === true) {
            for (const doc of subscribers.values()) {
                if (
                    doc.unsubscribeTokenHash === filter.unsubscribeTokenHash &&
                    doc.isSubscribed === true
                ) {
                    doc.isSubscribed = update.$set.isSubscribed;
                    return { ...doc };
                }
            }
            return null;
        }

        // Handle subscribeNewsletter atomic pattern: { email, isSubscribed: false } + upsert
        const existing = subscribers.get(filter.email);
        if (existing) {
            if (existing.isSubscribed === filter.isSubscribed) {
                Object.assign(existing, update.$set);
                return { ...existing };
            }
            if (options?.upsert) {
                const dupErr = new Error("E11000 duplicate key error collection: newsletter_subscribers index: email_1");
                dupErr.code = 11000;
                dupErr.keyPattern = { email: 1 };
                dupErr.keyValue = { email: filter.email };
                throw dupErr;
            }
            return null;
        }

        if (options?.upsert) {
            const newDoc = { _id: `sub-${subscribers.size + 1}`, ...update.$set };
            subscribers.set(filter.email, newDoc);
            return { ...newDoc };
        }
        return null;
    }
});

mockModule("../config/env.js", {
    getFrontendUrl: () => frontendUrlBehavior()
});

mockModule("../utils/email.js", {
    validateEmailWithMx: (email) => validateEmailBehavior(email),
    sendEmail: async (payload) => {
        sentPayloads.push(payload);
        return sendEmailBehavior(payload);
    }
});

const {
    subscribeNewsletter,
    unsubscribeNewsletter
} = require("../Controllers/storefrontController");
const { sendNewsletterWelcomeEmail } = require("../services/emailService");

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

const flushAsync = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("AUD-BE-07 Stage 1: Newsletter subscription reliability (mocked)", () => {
    let origConsoleError;
    let capturedErrors;

    beforeEach(() => {
        subscribers = new Map();
        findOneAndUpdateOverride = null;
        frontendUrlBehavior = () => "https://aurelia.example";
        sendEmailBehavior = async () => ({ messageId: "mock-id" });
        sentPayloads = [];
        dbWriteCalls = 0;
        capturedErrors = [];
        origConsoleError = console.error;
        console.error = (...args) => capturedErrors.push(args.join(" "));
    });

    afterEach(() => {
        console.error = origConsoleError;
    });

    it("1. new subscriber + SMTP success persists SHA-256 hash, sends one Aurelia-layout email, returns 201", async () => {
        const res = await invokeHandler(subscribeNewsletter, { body: { email: "  NewUser@Example.COM " } });
        await flushAsync();

        assert.equal(res.statusCode, 201);
        assert.equal(res.nextCalled, false);
        assert.deepEqual(res.body, {
            success: true,
            message: "Subscribed to newsletter successfully",
            data: null
        });

        const stored = subscribers.get("newuser@example.com");
        assert.ok(stored);
        assert.equal(stored.isSubscribed, true);
        assert.equal(sentPayloads.length, 1);
        assert.equal(sentPayloads[0].to, "newuser@example.com");
        assert.match(sentPayloads[0].html, /AURELIA/);
        assert.match(sentPayloads[0].html, /Welcome to the Inner Circle/);

        const urlMatch = sentPayloads[0].text.match(/\?token=([0-9a-f]{64})/);
        assert.ok(urlMatch, "Expected 64-hex raw unsubscribe token in email URL");
        const rawToken = urlMatch[1];
        const expectedHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        assert.equal(stored.unsubscribeTokenHash, expectedHash);
        assert.notEqual(stored.unsubscribeTokenHash, rawToken);
        assert.ok(!JSON.stringify(res.body).includes(rawToken));
    });

    it("2. new subscriber + SMTP rejection returns 201, persists subscriber, never calls next(err), logs safely", async () => {
        sendEmailBehavior = async () => {
            const err = new Error("SMTP timeout for fail@example.com /newsletter/unsubscribe?token=secret");
            err.code = "ETIMEDOUT";
            throw err;
        };

        const res = await invokeHandler(subscribeNewsletter, { body: { email: "fail@example.com" } });
        await flushAsync();

        assert.equal(res.statusCode, 201);
        assert.equal(res.nextCalled, false);
        assert.equal(res.body.message, "Subscribed to newsletter successfully");
        assert.equal(subscribers.get("fail@example.com")?.isSubscribed, true);

        assert.equal(capturedErrors.length, 1);
        assert.equal(capturedErrors[0], "[ERROR] Newsletter welcome email dispatch failed (ETIMEDOUT)");

        const combinedLogs = capturedErrors.join("\n");
        const rawToken = sentPayloads[0].text.match(/\?token=([0-9a-f]{64})/)[1];
        assert.ok(!combinedLogs.includes("fail@example.com"));
        assert.ok(!combinedLogs.includes(rawToken));
        assert.ok(!combinedLogs.includes(subscribers.get("fail@example.com").unsubscribeTokenHash));
        assert.ok(!combinedLogs.includes("unsubscribe"));
        assert.ok(!combinedLogs.includes("SMTP timeout"));
    });

    it("3. slow/hung SMTP does not block the HTTP 201 response", async () => {
        let resolveMail;
        sendEmailBehavior = () =>
            new Promise((resolve) => {
                resolveMail = resolve;
            });

        const started = Date.now();
        const res = await invokeHandler(subscribeNewsletter, { body: { email: "slow@example.com" } });
        const elapsedMs = Date.now() - started;

        assert.equal(res.statusCode, 201);
        assert.ok(elapsedMs < 500, `Expected non-blocking response, got ${elapsedMs}ms`);
        if (resolveMail) resolveMail({ messageId: "late" });
        await flushAsync();
    });

    it("4. already-active subscriber returns identical 201 without rotating token, changing subscribedAt, or sending email", async () => {
        const originalDate = new Date("2026-01-01T00:00:00.000Z");
        subscribers.set("active@example.com", {
            _id: "sub-active",
            email: "active@example.com",
            isSubscribed: true,
            unsubscribeTokenHash: "original-hash-value",
            subscribedAt: originalDate
        });

        const res = await invokeHandler(subscribeNewsletter, { body: { email: "active@example.com" } });
        await flushAsync();

        assert.equal(res.statusCode, 201);
        assert.equal(res.nextCalled, false);
        assert.deepEqual(res.body, {
            success: true,
            message: "Subscribed to newsletter successfully",
            data: null
        });

        const stored = subscribers.get("active@example.com");
        assert.equal(stored.unsubscribeTokenHash, "original-hash-value");
        assert.equal(stored.subscribedAt.getTime(), originalDate.getTime());
        assert.equal(sentPayloads.length, 0);
    });

    it("5. previously unsubscribed user is reactivated with new token hash and receives exactly one email", async () => {
        subscribers.set("returning@example.com", {
            _id: "sub-ret",
            email: "returning@example.com",
            isSubscribed: false,
            unsubscribeTokenHash: "old-token-hash",
            subscribedAt: new Date("2025-01-01T00:00:00.000Z")
        });

        const res = await invokeHandler(subscribeNewsletter, { body: { email: "returning@example.com" } });
        await flushAsync();

        assert.equal(res.statusCode, 201);
        assert.equal(res.nextCalled, false);
        const stored = subscribers.get("returning@example.com");
        assert.equal(stored.isSubscribed, true);
        assert.notEqual(stored.unsubscribeTokenHash, "old-token-hash");
        assert.equal(sentPayloads.length, 1);
    });

    it("6. database upsert failure propagates to next(error) and does not dispatch email", async () => {
        const dbErr = new Error("MongoNetworkError: connection lost");
        findOneAndUpdateOverride = async () => {
            throw dbErr;
        };

        const res = await invokeHandler(subscribeNewsletter, { body: { email: "dbdown@example.com" } });
        await flushAsync();

        assert.equal(res.nextCalled, true);
        assert.equal(res.nextError, dbErr);
        assert.equal(res.statusCode, null);
        assert.equal(sentPayloads.length, 0);
    });

    it("7. unrelated E11000 (non-email index or missing key metadata) propagates to next(error) without email", async () => {
        const tokenDupErr = new Error("E11000 duplicate key on unsubscribeTokenHash");
        tokenDupErr.code = 11000;
        tokenDupErr.keyPattern = { unsubscribeTokenHash: 1 };
        findOneAndUpdateOverride = async () => {
            throw tokenDupErr;
        };

        const resToken = await invokeHandler(subscribeNewsletter, { body: { email: "tokendup@example.com" } });
        assert.equal(resToken.nextCalled, true);
        assert.equal(resToken.nextError, tokenDupErr);
        assert.equal(sentPayloads.length, 0);

        const unknownDupErr = new Error("E11000 without key metadata");
        unknownDupErr.code = 11000;
        findOneAndUpdateOverride = async () => {
            throw unknownDupErr;
        };

        const resUnknown = await invokeHandler(subscribeNewsletter, { body: { email: "unknowndup@example.com" } });
        assert.equal(resUnknown.nextCalled, true);
        assert.equal(resUnknown.nextError, unknownDupErr);
        assert.equal(sentPayloads.length, 0);
    });

    it("8. invalid email returns 400 with no database write and no email", async () => {
        const res = await invokeHandler(subscribeNewsletter, { body: { email: "not-an-email" } });
        await flushAsync();

        assert.equal(res.nextCalled, true);
        assert.equal(res.nextError.statusCode, 400);
        assert.equal(dbWriteCalls, 0);
        assert.equal(sentPayloads.length, 0);
    });

    it("9. sanitizes unsafe error code values in sendNewsletterWelcomeEmail to UNKNOWN_ERROR", async () => {
        sendEmailBehavior = async () => {
            const err = new Error("sensitive details secret@example.com");
            err.code = "secret@example.com /newsletter/unsubscribe?token=abc";
            throw err;
        };

        await sendNewsletterWelcomeEmail({
            email: "secret@example.com",
            unsubscribeUrl: "https://aurelia.example/newsletter/unsubscribe?token=abc"
        });

        assert.equal(capturedErrors.length, 1);
        assert.equal(capturedErrors[0], "[ERROR] Newsletter welcome email dispatch failed (UNKNOWN_ERROR)");
    });

    it("10. unsubscribe flow works with the raw token sent in the welcome email", async () => {
        await invokeHandler(subscribeNewsletter, { body: { email: "unsub@example.com" } });
        await flushAsync();

        const rawToken = sentPayloads[0].text.match(/\?token=([0-9a-f]{64})/)[1];
        const unsubRes = await invokeHandler(unsubscribeNewsletter, { body: { token: rawToken } });

        assert.equal(unsubRes.statusCode, 200);
        assert.equal(unsubRes.body.message, "Unsubscribed from newsletter successfully");
        assert.equal(subscribers.get("unsub@example.com").isSubscribed, false);
    });

    it("11. email preparation failure after persistence still returns 201 and logs safely", async () => {
        frontendUrlBehavior = () => {
            const err = new Error("FRONTEND_URL invalid for prep@example.com");
            err.code = "ENV_INVALID";
            throw err;
        };

        const res = await invokeHandler(subscribeNewsletter, { body: { email: "prep@example.com" } });
        await flushAsync();

        assert.equal(res.statusCode, 201);
        assert.equal(res.nextCalled, false);
        assert.equal(subscribers.get("prep@example.com")?.isSubscribed, true);
        assert.equal(sentPayloads.length, 0);
        assert.equal(capturedErrors.length, 1);
        assert.equal(capturedErrors[0], "[ERROR] Newsletter welcome email preparation failed (ENV_INVALID)");
    });
});
