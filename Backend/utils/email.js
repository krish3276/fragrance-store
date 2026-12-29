const dns = require("dns").promises;
const nodemailer = require("nodemailer");
const AppError = require("./AppError");

const EMAIL_FORMAT_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/**
 * Validates email syntax and checks that the domain has active MX records (rejects fake/non-existent domains).
 */
const validateEmailWithMx = async (email) => {
    const normalized = String(email || "").trim().toLowerCase();
    if (!EMAIL_FORMAT_REGEX.test(normalized)) {
        throw new AppError("Please provide a valid email address", 400, "VALIDATION_ERROR");
    }

    const domain = normalized.split("@")[1];
    let timerId;
    try {
        const mxRecords = await Promise.race([
            dns.resolveMx(domain),
            new Promise((_, reject) => {
                timerId = setTimeout(() => reject(new Error("DNS_TIMEOUT")), 6000);
            })
        ]);
        const hasValidMx =
            Array.isArray(mxRecords) &&
            mxRecords.some((rec) => rec && rec.exchange && rec.exchange.trim() !== "");

        if (!hasValidMx) {
            throw new AppError(
                "Email domain does not exist or cannot receive emails",
                400,
                "INVALID_EMAIL_DOMAIN"
            );
        }
    } catch (err) {
        if (err instanceof AppError) throw err;
        throw new AppError(
            "Email domain does not exist or cannot receive emails",
            400,
            "INVALID_EMAIL_DOMAIN"
        );
    } finally {
        if (timerId) clearTimeout(timerId);
    }

    return normalized;
};

const DEFAULT_SMTP_CONNECTION_TIMEOUT_MS = 5000;
const DEFAULT_SMTP_GREETING_TIMEOUT_MS = 5000;
const DEFAULT_SMTP_SOCKET_TIMEOUT_MS = 10000;
const MIN_SMTP_TIMEOUT_MS = 1000;
const MAX_SMTP_TIMEOUT_MS = 30000;

const parseSmtpTimeoutMs = (rawValue, defaultMs) => {
    if (rawValue === undefined || rawValue === null || String(rawValue).trim() === "") {
        return defaultMs;
    }
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        return defaultMs;
    }
    return Math.min(MAX_SMTP_TIMEOUT_MS, Math.max(MIN_SMTP_TIMEOUT_MS, Math.round(parsed)));
};

const getSmtpTimeouts = () => ({
    connectionTimeout: parseSmtpTimeoutMs(
        process.env.SMTP_CONNECTION_TIMEOUT_MS,
        DEFAULT_SMTP_CONNECTION_TIMEOUT_MS
    ),
    greetingTimeout: parseSmtpTimeoutMs(
        process.env.SMTP_GREETING_TIMEOUT_MS,
        DEFAULT_SMTP_GREETING_TIMEOUT_MS
    ),
    socketTimeout: parseSmtpTimeoutMs(
        process.env.SMTP_SOCKET_TIMEOUT_MS,
        DEFAULT_SMTP_SOCKET_TIMEOUT_MS
    )
});

let cachedTransporter = null;

const getTransporter = () => {
    if (cachedTransporter) {
        return cachedTransporter;
    }

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
        return null;
    }

    const timeouts = getSmtpTimeouts();
    cachedTransporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: String(process.env.SMTP_SECURE || "false").toLowerCase() === "true",
        connectionTimeout: timeouts.connectionTimeout,
        greetingTimeout: timeouts.greetingTimeout,
        socketTimeout: timeouts.socketTimeout,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
        }
    });

    return cachedTransporter;
};

/**
 * Sends a transactional email when SMTP is configured; falls back to dev console notice otherwise.
 */
const sendEmail = async ({ to, subject, text, html }) => {
    const transporter = getTransporter();

    if (!transporter) {
        if (process.env.NODE_ENV === "production") {
            throw new Error("SMTP configuration is missing in production environment");
        }
        console.info(`[DEV EMAIL] To: ${to} | Subject: ${subject}`);
        return { mocked: true };
    }

    return transporter.sendMail({
        from: process.env.EMAIL_FROM || process.env.SMTP_USER,
        to,
        subject,
        text,
        html
    });
};

module.exports = { sendEmail, validateEmailWithMx, getSmtpTimeouts, parseSmtpTimeoutMs };
