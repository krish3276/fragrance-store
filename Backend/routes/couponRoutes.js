const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const { validateCoupon, getAvailableCoupons } = require("../Controllers/couponController");

const router = express.Router();

router.get("/available", authMiddleware, getAvailableCoupons);
router.post("/validate", authMiddleware, validateCoupon);

module.exports = router;
