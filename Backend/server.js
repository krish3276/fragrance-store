require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const { validateProductionEnv } = require("./config/env");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const adminUserRoutes = require("./routes/adminUserRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const adminCategoryRoutes = require("./routes/adminCategoryRoutes");
const collectionRoutes = require("./routes/collectionRoutes");
const adminCollectionRoutes = require("./routes/adminCollectionRoutes");
const productRoutes = require("./routes/productRoutes");
const adminProductRoutes = require("./routes/adminProductRoutes");
const adminUploadRoutes = require("./routes/adminUploadRoutes");
const cartRoutes = require("./routes/cartRoutes");
const wishlistRoutes = require("./routes/wishlistRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const adminReviewRoutes = require("./routes/adminReviewRoutes");
const couponRoutes = require("./routes/couponRoutes");
const adminCouponRoutes = require("./routes/adminCouponRoutes");
const orderRoutes = require("./routes/orderRoutes");
const adminOrderRoutes = require("./routes/adminOrderRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const storefrontRoutes = require("./routes/storefrontRoutes");
const adminStorefrontRoutes = require("./routes/adminStorefrontRoutes");
const adminDashboardRoutes = require("./routes/adminDashboardRoutes");
const { handleRazorpayWebhook } = require("./Controllers/paymentController");
const {
    startBackgroundWorkers,
    stopBackgroundWorkers
} = require("./workers/backgroundWorkers");
const errorMiddleware = require("./Middleware/errorMiddleware");
const { parseSanitizedQuery, sanitizeMiddleware } = require("./Middleware/sanitizeMiddleware");
const { generalApiLimiter } = require("./Middleware/rateLimitMiddleware");
const { sendError } = require("./utils/apiResponse");

const app = express();

// Sanitize query strings inside Express 5's query parser (req.query is a getter)
app.set("query parser", parseSanitizedQuery);

// Apply standard HTTP security headers
app.use(helmet());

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

// Mount Razorpay webhook raw-body parser BEFORE express.json() so HMAC verification receives exact bytes
app.post(
    "/api/payments/razorpay/webhook",
    express.raw({ type: "application/json" }),
    handleRazorpayWebhook
);

app.use(express.json({ limit: "200kb" }));
app.use(sanitizeMiddleware);

const DB_STATE_MAP = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting"
};

// Lightweight hosting-independent health & database readiness check (unauthenticated, excluded from /api rate limiter)
app.get("/health", (req, res) => {
    const readyState = mongoose.connection.readyState;
    const isConnected = readyState === 1;
    const database = DB_STATE_MAP[readyState] || "disconnected";

    return res.status(isConnected ? 200 : 503).json({
        status: isConnected ? "ok" : "error",
        database,
        timestamp: new Date().toISOString()
    });
});

// General API rate limiter (excluding Razorpay webhook)
app.use("/api", (req, res, next) => {
    if (req.originalUrl === "/api/payments/razorpay/webhook") {
        return next();
    }
    return generalApiLimiter(req, res, next);
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin/users", adminUserRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/admin/categories", adminCategoryRoutes);
app.use("/api/collections", collectionRoutes);
app.use("/api/admin/collections", adminCollectionRoutes);
app.use("/api/products", productRoutes);
app.use("/api/admin/products", adminProductRoutes);
app.use("/api/admin/uploads", adminUploadRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/admin/reviews", adminReviewRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/admin/coupons", adminCouponRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/admin/orders", adminOrderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/admin/dashboard", adminDashboardRoutes);
app.use("/api/admin", adminStorefrontRoutes);
app.use("/api", storefrontRoutes);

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

let processHandlersRegistered = false;

const createGracefulShutdown = ({
    server,
    mongooseInstance = mongoose,
    stopWorkers = stopBackgroundWorkers,
    exit = process.exit,
    logger = console,
    graceMs = 10000
} = {}) => {
    let shuttingDown = false;
    let shutdownPromise = null;

    return (signal, exitCode = 0) => {
        if (shuttingDown) {
            return shutdownPromise;
        }
        shuttingDown = true;
        logger.log(`Shutdown initiated (${signal}). Closing server and database connections...`);

        shutdownPromise = (async () => {
            let finalCode = exitCode;
            const forceTimer = setTimeout(() => {
                logger.error(`Graceful shutdown timed out after ${graceMs}ms. Forcing exit.`);
                exit(1);
            }, graceMs);
            if (typeof forceTimer.unref === "function") {
                forceTimer.unref();
            }

            try {
                if (typeof stopWorkers === "function") {
                    stopWorkers();
                }

                if (server && typeof server.close === "function") {
                    await new Promise((resolve, reject) => {
                        server.close((err) => (err ? reject(err) : resolve()));
                    });
                }

                if (mongooseInstance?.connection && mongooseInstance.connection.readyState !== 0) {
                    await mongooseInstance.connection.close(false);
                }
            } catch (err) {
                finalCode = 1;
                logger.error(`Error during graceful shutdown: ${err?.message || "Unknown error"}`);
            } finally {
                clearTimeout(forceTimer);
            }

            exit(finalCode);
            return finalCode;
        })();

        return shutdownPromise;
    };
};

const startServer = async () => {
    try {
        validateProductionEnv();
        await connectDB();
        startBackgroundWorkers();

        const PORT = process.env.PORT || 5000;

        const server = app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });

        if (!processHandlersRegistered) {
            processHandlersRegistered = true;
            const shutdown = createGracefulShutdown({ server });

            process.on("SIGTERM", () => shutdown("SIGTERM", 0));
            process.on("SIGINT", () => shutdown("SIGINT", 0));
            process.on("unhandledRejection", (reason) => {
                console.error(
                    `Unhandled promise rejection: ${reason?.message || String(reason)}`
                );
                shutdown("unhandledRejection", 1);
            });
            process.on("uncaughtException", (err) => {
                console.error(`Uncaught exception: ${err?.message || "Unknown error"}`);
                shutdown("uncaughtException", 1);
            });
        }

        return server;
    } catch (error) {
        console.error("Server startup failed:", error?.message || "Unknown error");
        process.exit(1);
    }
};

if (require.main === module) {
    startServer();
}

module.exports = { app, startServer, createGracefulShutdown };
