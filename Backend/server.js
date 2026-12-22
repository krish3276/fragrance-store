require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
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
const { startBackgroundWorkers } = require("./workers/backgroundWorkers");
const errorMiddleware = require("./Middleware/errorMiddleware");
const { sanitizeMiddleware } = require("./Middleware/sanitizeMiddleware");
const { generalApiLimiter } = require("./Middleware/rateLimitMiddleware");
const { sendError } = require("./utils/apiResponse");

const app = express();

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

const startServer = async () => {
    try {
        validateProductionEnv();
        await connectDB();
        startBackgroundWorkers();

        const PORT = process.env.PORT || 5000;

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
};

if (require.main === module) {
    startServer();
}

module.exports = { app, startServer };
