const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const { getDashboardStats, getDashboardAnalytics } = require("../Controllers/dashboardController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/stats", getDashboardStats);
router.get("/analytics", getDashboardAnalytics);

module.exports = router;
