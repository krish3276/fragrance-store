const AppError = require("../utils/AppError");

const isHttpsUrl = (value) => {
    try {
        const parsed = new URL(String(value || "").trim());
        return parsed.protocol === "https:";
    } catch {
        return false;
    }
};

/**
 * Returns normalized FRONTEND_URL.
 * In production, missing FRONTEND_URL throws a configuration error instead of falling back to localhost.
 */
const getFrontendUrl = () => {
    const raw = (process.env.FRONTEND_URL || "").trim();
    if (!raw) {
        if (process.env.NODE_ENV === "production") {
            throw new AppError(
                "FRONTEND_URL is required in production and cannot fall back to localhost",
                500,
                "CONFIG_ERROR"
            );
        }
        return "http://localhost:5173";
    }
    return raw.split(",")[0].trim().replace(/\/+$/, "");
};

/**
 * Validates required production environment variables when NODE_ENV === "production".
 * Never includes secret values in thrown error messages.
 */
const validateProductionEnv = () => {
    if (process.env.NODE_ENV !== "production") {
        return;
    }

    const requiredVars = [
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

    const missing = requiredVars.filter((name) => !(process.env[name] || "").trim());
    if (missing.length > 0) {
        throw new Error(
            `Missing required production environment variables: ${missing.join(", ")}`
        );
    }

    const frontendUrl = getFrontendUrl();
    if (!isHttpsUrl(frontendUrl)) {
        throw new Error("FRONTEND_URL must be a valid https:// URL in production");
    }

    const origins = String(process.env.CORS_ORIGINS || "")
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean);

    if (origins.length === 0 || origins.some((o) => !isHttpsUrl(o))) {
        throw new Error("CORS_ORIGINS must contain valid https:// origins in production");
    }
};

module.exports = {
    getFrontendUrl,
    validateProductionEnv
};
