const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const {
    getWishlist,
    addToWishlist,
    removeFromWishlist
} = require("../Controllers/wishlistController");

const router = express.Router();

router.use(authMiddleware);

router.get("/", getWishlist);
router.post("/:productId", addToWishlist);
router.delete("/:productId", removeFromWishlist);

module.exports = router;
