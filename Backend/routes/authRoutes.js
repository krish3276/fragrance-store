const express = require("express");

const router = express.Router();

// Import controller
const { signup, login, getProfile } = require("../Controllers/authController");

const authMiddleware = require("../Middleware/authmiddleware");

// Signup API
router.post("/signup", signup);

//Login API
router.post("/login", login);
router.get("/profile", authMiddleware, getProfile);

// Export router
module.exports = router;
