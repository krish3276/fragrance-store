const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const {
    checkout,
    getMyOrders,
    getMyOrderByNumber,
    cancelMyOrder
} = require("../Controllers/orderController");

const router = express.Router();

router.use(authMiddleware);

router.post("/checkout", checkout);
router.get("/", getMyOrders);
router.get("/:orderNumber", getMyOrderByNumber);
router.patch("/:orderNumber/cancel", cancelMyOrder);

module.exports = router;
