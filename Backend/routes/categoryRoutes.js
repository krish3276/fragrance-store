const express = require("express");
const { listCategories, getCategoryBySlug } = require("../Controllers/categoryController");

const router = express.Router();

router.get("/", listCategories);
router.get("/:slug", getCategoryBySlug);

module.exports = router;
