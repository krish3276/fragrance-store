const express = require("express");
const { listProducts, getProductBySlug } = require("../Controllers/productController");
const { getProductReviews } = require("../Controllers/reviewController");

const router = express.Router();

router.get("/", listProducts);
router.get("/:productId/reviews", getProductReviews);
router.get("/:slug", getProductBySlug);

module.exports = router;
