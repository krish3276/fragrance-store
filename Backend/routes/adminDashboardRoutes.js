const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const { getDashboardStats } = require("../Controllers/dashboardController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/stats", getDashboardStats);

module.exports = router;
