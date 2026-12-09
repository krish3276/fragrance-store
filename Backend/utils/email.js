const nodemailer = require("nodemailer");

let cachedTransporter = null;

const getTransporter = () => {
    if (cachedTransporter) {
        return cachedTransporter;
    }

    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
        return null;
    }

    cachedTransporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: String(process.env.SMTP_SECURE || "false").toLowerCase() === "true",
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

module.exports = { sendEmail };
