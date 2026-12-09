const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const {
    adminListProducts,
    adminGetProduct,
    createProduct,
    updateProduct,
    updateVariantStock,
    deleteProduct
} = require("../Controllers/productController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", adminListProducts);
router.get("/:productId", adminGetProduct);
router.post("/", createProduct);
router.put("/:productId", updateProduct);
router.patch("/:productId/variants/:variantId/stock", updateVariantStock);
router.delete("/:productId", deleteProduct);

module.exports = router;
