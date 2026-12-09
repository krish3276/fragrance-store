const rateLimit = require("express-rate-limit");

const createLimiter = (max, message, errorCode) =>
    rateLimit({
        windowMs: 15 * 60 * 1000,
        max,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req, res) =>
            res.status(429).json({
                success: false,
                message,
                errorCode
            })
    });

// Strict limiter for login, signup, forgot-password, and reset-password
const authLimiter = createLimiter(
    10,
    "Too many authentication attempts. Please try again after 15 minutes.",
    "RATE_LIMIT_EXCEEDED"
);

// Limiter for customer payment order/verify endpoints (excludes webhook)
const paymentLimiter = createLimiter(
    20,
    "Too many payment requests. Please try again later.",
    "RATE_LIMIT_EXCEEDED"
);

// Limiter for public contact and newsletter forms
const publicFormLimiter = createLimiter(
    5,
    "Too many form submissions. Please try again later.",
    "RATE_LIMIT_EXCEEDED"
);

// General API limiter (webhook must be excluded)
const generalApiLimiter = createLimiter(
    200,
    "Too many requests. Please try again later.",
    "RATE_LIMIT_EXCEEDED"
);

module.exports = {
    authLimiter,
    paymentLimiter,
    publicFormLimiter,
    generalApiLimiter
};
