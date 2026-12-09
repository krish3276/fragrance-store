const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const {
    adminListCoupons,
    createCoupon,
    updateCoupon,
    deleteCoupon
} = require("../Controllers/couponController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", adminListCoupons);
router.post("/", createCoupon);
router.put("/:couponId", updateCoupon);
router.delete("/:couponId", deleteCoupon);

module.exports = router;
