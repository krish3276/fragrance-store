const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const { paymentLimiter } = require("../Middleware/rateLimitMiddleware");
const {
    createRazorpayOrder,
    verifyRazorpayPayment
} = require("../Controllers/paymentController");

const router = express.Router();

router.use(authMiddleware, paymentLimiter);

router.post("/razorpay/create-order", createRazorpayOrder);
router.post("/razorpay/verify", verifyRazorpayPayment);

module.exports = router;
