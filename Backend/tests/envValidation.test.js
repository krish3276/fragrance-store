const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { validateProductionEnv } = require("../config/env");

const ENV_KEYS = [
    "NODE_ENV",
    "MONGO_URI",
    "JWT_SECRET",
    "FRONTEND_URL",
    "CORS_ORIGINS",
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
    "CLOUDINARY_UPLOAD_PRESET",
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "SMTP_HOST",
    "SMTP_USER",
    "SMTP_PASS"
];

const validProdEnv = {
    NODE_ENV: "production",
    MONGO_URI: "mongodb+srv://dummy:dummy@cluster.example.net/test",
    JWT_SECRET: "super_secret_jwt_value_never_print",
    FRONTEND_URL: "https://store.example.com",
    CORS_ORIGINS: "https://store.example.com",
    CLOUDINARY_CLOUD_NAME: "demo",
    CLOUDINARY_API_KEY: "demo_key",
    CLOUDINARY_API_SECRET: "super_secret_cloud_value",
    CLOUDINARY_UPLOAD_PRESET: "aurelia_signed_5mb",
    RAZORPAY_KEY_ID: "rzp_test_dummy",
    RAZORPAY_KEY_SECRET: "super_secret_rzp_value",
    RAZORPAY_WEBHOOK_SECRET: "super_secret_webhook_value",
    SMTP_HOST: "smtp.example.com",
    SMTP_USER: "noreply@example.com",
    SMTP_PASS: "super_secret_smtp_value"
};

describe("validateProductionEnv (AUD-BE-05)", () => {
    let snapshot;

    beforeEach(() => {
        snapshot = {};
        for (const k of ENV_KEYS) {
            snapshot[k] = process.env[k];
            delete process.env[k];
        }
    });

    afterEach(() => {
        for (const k of ENV_KEYS) {
            if (snapshot[k] === undefined) delete process.env[k];
            else process.env[k] = snapshot[k];
        }
    });

    it("does not enforce production vars in development or test mode", () => {
        process.env.NODE_ENV = "development";
        assert.doesNotThrow(() => validateProductionEnv());

        process.env.NODE_ENV = "test";
        assert.doesNotThrow(() => validateProductionEnv());
    });

    it("requires all Razorpay and SMTP variables in production and never leaks secret values", () => {
        Object.assign(process.env, validProdEnv);
        delete process.env.RAZORPAY_KEY_ID;
        delete process.env.RAZORPAY_KEY_SECRET;
        delete process.env.RAZORPAY_WEBHOOK_SECRET;
        delete process.env.SMTP_HOST;
        delete process.env.SMTP_USER;
        delete process.env.SMTP_PASS;

        let caught = null;
        try {
            validateProductionEnv();
        } catch (err) {
            caught = err;
        }

        assert.ok(caught, "Expected validateProductionEnv to throw");
        for (const name of [
            "RAZORPAY_KEY_ID",
            "RAZORPAY_KEY_SECRET",
            "RAZORPAY_WEBHOOK_SECRET",
            "SMTP_HOST",
            "SMTP_USER",
            "SMTP_PASS"
        ]) {
            assert.match(caught.message, new RegExp(name));
        }
        assert.doesNotMatch(caught.message, /super_secret_/);
    });

    it("passes in production when all required variables are set with HTTPS URLs", () => {
        Object.assign(process.env, validProdEnv);
        assert.doesNotThrow(() => validateProductionEnv());
    });
});
