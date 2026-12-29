const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");

let mockUser = null;
let lastUpdated = null;
let sendEmailBehavior = async () => ({ messageId: "mock-id" });
let sentPayloads = [];

const mockModule = (relPath, exports) => {
    const resolved = require.resolve(path.join(__dirname, relPath));
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

mockModule("../Models/user.js", {
    findOne: async ({ email }) => (mockUser && mockUser.email === email ? mockUser : null),
    updateOne: async (_filter, update) => {
        lastUpdated = update.$set;
        return { modifiedCount: 1 };
    }
});

mockModule("../utils/email.js", {
    validateEmailWithMx: async (email) => String(email || "").trim().toLowerCase(),
    sendEmail: async (payload) => {
        sentPayloads.push(payload);
        return sendEmailBehavior(payload);
    }
});

const { forgotPassword } = require("../Controllers/authController");

const runForgotPassword = async (email) => {
    let statusCode = null;
    let body = null;
    let nextCalled = false;
    let nextError = null;
    const req = { body: { email } };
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
    await forgotPassword(req, res, next);
    return { statusCode, body, nextCalled, nextError };
};

describe("AUD-BE-06 Stage 1: forgotPassword security & SMTP handling (mocked)", () => {
    let origConsoleError;
    let capturedErrors;

    beforeEach(() => {
        mockUser = { _id: "user-1", email: "exists@example.com", isActive: true };
        lastUpdated = null;
        sentPayloads = [];
        sendEmailBehavior = async () => ({ messageId: "mock-id" });
        capturedErrors = [];
        origConsoleError = console.error;
        console.error = (...args) => capturedErrors.push(args.join(" "));
    });

    afterEach(() => {
        console.error = origConsoleError;
    });

    it("returns identical HTTP 200 and generic body for existing vs non-existing accounts without leaking token", async () => {
        const resExisting = await runForgotPassword("exists@example.com");
        await new Promise((r) => setImmediate(r));
        const resMissing = await runForgotPassword("missing@example.com");

        assert.equal(resExisting.statusCode, 200);
        assert.equal(resMissing.statusCode, 200);
        assert.deepEqual(resExisting.body, resMissing.body);
        assert.equal(resExisting.nextCalled, false);
        assert.equal(resMissing.nextCalled, false);
        assert.equal(resExisting.body.data, null);
        assert.match(resExisting.body.message, /If an account with that email exists/);
        assert.equal(sentPayloads.length, 1);

        // Verify SHA-256 hash stored, raw token not in HTTP response, ~15 min expiry
        const urlMatch = sentPayloads[0].text.match(/\/reset-password\/([0-9a-f]{64})/);
        assert.ok(urlMatch, "Expected 64-hex raw token in reset URL");
        const rawToken = urlMatch[1];
        const expectedHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        assert.equal(lastUpdated.resetPasswordToken, expectedHash);
        assert.notEqual(lastUpdated.resetPasswordToken, rawToken);
        assert.ok(!JSON.stringify(resExisting.body).includes(rawToken));
        const ttlMs = lastUpdated.resetPasswordExpires.getTime() - Date.now();
        assert.ok(ttlMs > 14 * 60 * 1000 && ttlMs <= 15 * 60 * 1000 + 2000);
    });

    it("returns identical HTTP 200 on SMTP rejection, never calls next(err), and logs no sensitive data", async () => {
        sendEmailBehavior = async () => {
            const err = new Error("SMTP failed for exists@example.com with secret_reset_token");
            err.code = "ETIMEDOUT";
            throw err;
        };

        const res = await runForgotPassword("exists@example.com");
        await new Promise((r) => setTimeout(r, 20));

        assert.equal(res.statusCode, 200);
        assert.equal(res.nextCalled, false);
        assert.equal(res.body.message, "If an account with that email exists, a password reset link has been sent.");
        assert.equal(capturedErrors.length, 1);
        assert.match(capturedErrors[0], /ETIMEDOUT/);

        const combinedLogs = capturedErrors.join("\n");
        const rawToken = sentPayloads[0].text.match(/\/reset-password\/([0-9a-f]{64})/)[1];
        assert.ok(!combinedLogs.includes(rawToken), "Log must not include raw reset token");
        assert.ok(!combinedLogs.includes(lastUpdated.resetPasswordToken), "Log must not include hashed token");
        assert.ok(!combinedLogs.includes("reset-password"), "Log must not include reset URL");
        assert.ok(!combinedLogs.includes("exists@example.com"), "Log must not include recipient email");
        assert.ok(!combinedLogs.includes("secret_reset_token"), "Log must not include raw SMTP error message");
    });

    it("does not block the HTTP response on a slow/hung SMTP server", async () => {
        let resolveMail;
        sendEmailBehavior = () =>
            new Promise((resolve) => {
                resolveMail = resolve;
            });

        const started = Date.now();
        const res = await runForgotPassword("exists@example.com");
        const elapsedMs = Date.now() - started;

        assert.equal(res.statusCode, 200);
        assert.ok(elapsedMs < 500, `Expected non-blocking response, got ${elapsedMs}ms`);
        if (resolveMail) resolveMail({ messageId: "late-ok" });
        await new Promise((r) => setImmediate(r));
    });

    it("handles concurrent forgot-password requests without crashing or corrupting stored hash", async () => {
        const [r1, r2] = await Promise.all([
            runForgotPassword("exists@example.com"),
            runForgotPassword("exists@example.com")
        ]);
        await new Promise((r) => setImmediate(r));

        assert.equal(r1.statusCode, 200);
        assert.equal(r2.statusCode, 200);
        assert.match(lastUpdated.resetPasswordToken, /^[0-9a-f]{64}$/);
        assert.ok(lastUpdated.resetPasswordExpires.getTime() > Date.now());
    });
});

describe("AUD-BE-06 Stage 1: SMTP timeout configuration validation", () => {
    it("uses conservative defaults and clamps/validates env overrides", () => {
        // Load real email.js without mock cache
        const emailPath = require.resolve("../utils/email.js");
        const cached = require.cache[emailPath];
        delete require.cache[emailPath];
        const snapshot = {
            SMTP_CONNECTION_TIMEOUT_MS: process.env.SMTP_CONNECTION_TIMEOUT_MS,
            SMTP_GREETING_TIMEOUT_MS: process.env.SMTP_GREETING_TIMEOUT_MS,
            SMTP_SOCKET_TIMEOUT_MS: process.env.SMTP_SOCKET_TIMEOUT_MS
        };
        try {
            delete process.env.SMTP_CONNECTION_TIMEOUT_MS;
            delete process.env.SMTP_GREETING_TIMEOUT_MS;
            delete process.env.SMTP_SOCKET_TIMEOUT_MS;
            const { getSmtpTimeouts, parseSmtpTimeoutMs } = require("../utils/email.js");

            assert.deepEqual(getSmtpTimeouts(), {
                connectionTimeout: 5000,
                greetingTimeout: 5000,
                socketTimeout: 10000
            });
            assert.equal(parseSmtpTimeoutMs("invalid", 5000), 5000);
            assert.equal(parseSmtpTimeoutMs("-50", 5000), 5000);
            assert.equal(parseSmtpTimeoutMs("100", 5000), 1000);
            assert.equal(parseSmtpTimeoutMs("999999", 5000), 30000);
            assert.equal(parseSmtpTimeoutMs("7500", 5000), 7500);
        } finally {
            for (const [k, v] of Object.entries(snapshot)) {
                if (v === undefined) delete process.env[k];
                else process.env[k] = v;
            }
            require.cache[emailPath] = cached;
        }
    });
});
