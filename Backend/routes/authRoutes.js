const express = require("express");

const router = express.Router();

const {
    signup,
    login,
    logout,
    getProfile,
    changePassword,
    forgotPassword,
    resetPassword
} = require("../Controllers/authController");

const authMiddleware = require("../Middleware/authmiddleware");
const { authLimiter } = require("../Middleware/rateLimitMiddleware");

// Public authentication routes (rate-limited)
router.post("/signup", authLimiter, signup);
router.post("/login", authLimiter, login);
router.post("/forgot-password", authLimiter, forgotPassword);
router.post("/reset-password/:token", authLimiter, resetPassword);

// Protected authentication routes
router.post("/logout", authMiddleware, logout);
router.get("/profile", authMiddleware, getProfile);
router.put("/change-password", authMiddleware, changePassword);

module.exports = router;
