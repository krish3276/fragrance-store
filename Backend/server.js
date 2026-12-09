require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const errorMiddleware = require("./Middleware/errorMiddleware");
const { generalApiLimiter } = require("./Middleware/rateLimitMiddleware");
const { sendError } = require("./utils/apiResponse");

const app = express();

// Trust first reverse proxy hop for accurate client IP rate limiting
app.set("trust proxy", 1);

// CORS allowlist from CORS_ORIGINS env var (falls back to local Vite dev server in non-production)
const allowedOrigins = (
    process.env.CORS_ORIGINS ||
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173")
)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error("Origin not allowed by CORS"));
        },
        credentials: true
    })
);

// Note: Razorpay webhook raw-body parser will be mounted on /api/payments/razorpay/webhook before express.json()
app.use(express.json());

// General API rate limiter (excluding Razorpay webhook)
app.use("/api", (req, res, next) => {
    if (req.originalUrl === "/api/payments/razorpay/webhook") {
        return next();
    }
    return generalApiLimiter(req, res, next);
});

app.use("/api/auth", authRoutes);

// 404 handler for unmatched routes
app.use((req, res) => {
    return sendError(res, {
        statusCode: 404,
        message: `Route not found: ${req.method} ${req.originalUrl}`,
        errorCode: "NOT_FOUND"
    });
});

// Centralized error handler
app.use(errorMiddleware);

const startServer = async () => {
    try {
        await connectDB();

        const PORT = process.env.PORT || 5000;

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
};

startServer();
