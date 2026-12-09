const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const {
    getCart,
    addToCart,
    updateCartItemQuantity,
    removeCartItem,
    clearCart
} = require("../Controllers/cartController");

const router = express.Router();

router.use(authMiddleware);

router.get("/", getCart);
router.post("/items", addToCart);
router.patch("/items/:productId/:variantId", updateCartItemQuantity);
router.delete("/items/:productId/:variantId", removeCartItem);
router.delete("/", clearCart);

module.exports = router;
