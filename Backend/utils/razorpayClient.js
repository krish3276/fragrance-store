const crypto = require("crypto");
const Razorpay = require("razorpay");
const AppError = require("../utils/AppError");

let razorpayInstance = null;

/**
 * Returns a configured Razorpay SDK instance.
 */
const getRazorpayClient = () => {
    if (razorpayInstance) return razorpayInstance;

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
        throw new AppError("Razorpay credentials are not configured", 500, "RAZORPAY_NOT_CONFIGURED");
    }

    razorpayInstance = new Razorpay({
        key_id: keyId,
        key_secret: keySecret
    });

    return razorpayInstance;
};

/**
 * Verifies Razorpay checkout HMAC-SHA256 signature using timing-safe comparison.
 */
const verifyCheckoutSignature = ({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) => {
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
        throw new AppError("Razorpay credentials are not configured", 500, "RAZORPAY_NOT_CONFIGURED");
    }

    const expected = crypto
        .createHmac("sha256", keySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

    const expectedBuf = Buffer.from(expected, "utf8");
    const actualBuf = Buffer.from(String(razorpaySignature || ""), "utf8");

    if (expectedBuf.length !== actualBuf.length) {
        return false;
    }

    return crypto.timingSafeEqual(expectedBuf, actualBuf);
};

/**
 * Verifies Razorpay webhook HMAC-SHA256 signature against raw request body Buffer.
 */
const verifyWebhookSignature = (rawBody, signature) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret || !rawBody || !signature) {
        return false;
    }

    const expected = crypto
        .createHmac("sha256", webhookSecret)
        .update(rawBody)
        .digest("hex");

    const expectedBuf = Buffer.from(expected, "utf8");
    const actualBuf = Buffer.from(String(signature), "utf8");

    if (expectedBuf.length !== actualBuf.length) {
        return false;
    }

    return crypto.timingSafeEqual(expectedBuf, actualBuf);
};

/**
 * Sends a Razorpay refund request using direct HTTPS/fetch with the X-Refund-Idempotency header.
 */
const createIdempotentRefund = async (paymentId, payload, idempotencyKey) => {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
        throw new AppError("Razorpay credentials are not configured", 500, "RAZORPAY_NOT_CONFIGURED");
    }

    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
            method: "POST",
            headers: {
                Authorization: authHeader,
                "Content-Type": "application/json",
                "X-Refund-Idempotency": idempotencyKey
            },
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        let data = null;
        try {
            data = await response.json();
        } catch {
            data = null;
        }

        return {
            ok: response.ok,
            httpStatus: response.status,
            data
        };
    } finally {
        clearTimeout(timeout);
    }
};

/**
 * Paginates all Razorpay refund records for a paymentId (count=100 per page).
 */
const fetchAllRefundsForPayment = async (paymentId) => {
    const client = getRazorpayClient();
    const allItems = [];
    let skip = 0;
    const count = 100;

    while (true) {
        const res = await client.payments.fetchMultipleRefund(paymentId, { count, skip });
        const items = Array.isArray(res?.items) ? res.items : [];
        allItems.push(...items);

        if (items.length < count) {
            break;
        }
        skip += count;
    }

    return allItems;
};

module.exports = {
    getRazorpayClient,
    verifyCheckoutSignature,
    verifyWebhookSignature,
    createIdempotentRefund,
    fetchAllRefundsForPayment
};
