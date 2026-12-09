const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const {
    adminListUsers,
    adminGetUser,
    adminUpdateUserStatus
} = require("../Controllers/userController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", adminListUsers);
router.get("/:userId", adminGetUser);
router.patch("/:userId/status", adminUpdateUserStatus);

module.exports = router;
