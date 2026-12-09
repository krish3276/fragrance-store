const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const { validateCoupon } = require("../Controllers/couponController");

const router = express.Router();

router.post("/validate", authMiddleware, validateCoupon);

module.exports = router;
