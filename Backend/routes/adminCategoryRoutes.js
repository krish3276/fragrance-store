const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const {
    adminListCategories,
    createCategory,
    updateCategory,
    deleteCategory
} = require("../Controllers/categoryController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", adminListCategories);
router.post("/", createCategory);
router.put("/:categoryId", updateCategory);
router.delete("/:categoryId", deleteCategory);

module.exports = router;
