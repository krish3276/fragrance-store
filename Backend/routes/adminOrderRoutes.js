const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const {
    adminListOrders,
    adminGetOrder,
    adminUpdateOrderStatus
} = require("../Controllers/orderController");
const { adminRetryOrderRefund } = require("../Controllers/paymentController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", adminListOrders);
router.get("/:orderId", adminGetOrder);
router.patch("/:orderId/status", adminUpdateOrderStatus);
router.post("/:orderId/refund/retry", adminRetryOrderRefund);

module.exports = router;
