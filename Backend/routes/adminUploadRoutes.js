const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const { getUploadSignature } = require("../Controllers/productController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.post("/signature", getUploadSignature);

module.exports = router;
