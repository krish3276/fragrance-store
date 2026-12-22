const express = require("express");
const { publicFormLimiter } = require("../Middleware/rateLimitMiddleware");
const { listProducts, getProductBySlug, subscribeStockAlert } = require("../Controllers/productController");
const { getProductReviews } = require("../Controllers/reviewController");

const router = express.Router();

router.get("/", listProducts);
router.get("/:productId/reviews", getProductReviews);
router.post("/:productId/notify", publicFormLimiter, subscribeStockAlert);
router.get("/:slug", getProductBySlug);

module.exports = router;
