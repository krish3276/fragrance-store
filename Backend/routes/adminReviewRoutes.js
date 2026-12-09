const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const {
    adminListReviews,
    adminUpdateReviewApproval,
    adminDeleteReview
} = require("../Controllers/reviewController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", adminListReviews);
router.patch("/:reviewId/approval", adminUpdateReviewApproval);
router.delete("/:reviewId", adminDeleteReview);

module.exports = router;
