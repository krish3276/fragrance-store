const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const {
    createReview,
    updateOwnReview,
    deleteOwnReview
} = require("../Controllers/reviewController");

const router = express.Router();

router.use(authMiddleware);

router.post("/", createReview);
router.put("/:reviewId", updateOwnReview);
router.delete("/:reviewId", deleteOwnReview);

module.exports = router;
