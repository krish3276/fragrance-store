const express = require("express");
const { listProducts, getProductBySlug, subscribeStockAlert } = require("../Controllers/productController");
const { getProductReviews } = require("../Controllers/reviewController");

const router = express.Router();

router.get("/", listProducts);
router.get("/:productId/reviews", getProductReviews);
router.post("/:productId/notify", subscribeStockAlert);
router.get("/:slug", getProductBySlug);

module.exports = router;
