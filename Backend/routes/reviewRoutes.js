const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const {
    getFeaturedReviews,
    getReviewUploadSignature,
    createReview,
    updateOwnReview,
    deleteOwnReview
} = require("../Controllers/reviewController");

const router = express.Router();

router.get("/featured", getFeaturedReviews);

router.use(authMiddleware);

router.post("/upload-signature", getReviewUploadSignature);
router.post("/", createReview);
router.put("/:reviewId", updateOwnReview);
router.delete("/:reviewId", deleteOwnReview);

module.exports = router;
