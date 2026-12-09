const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const {
    adminUpdateContent,
    adminUpdateSettings,
    adminListContacts,
    adminUpdateContactStatus,
    adminListSubscribers
} = require("../Controllers/storefrontController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.put("/content", adminUpdateContent);
router.put("/settings", adminUpdateSettings);
router.get("/contact", adminListContacts);
router.patch("/contact/:id", adminUpdateContactStatus);
router.get("/newsletter", adminListSubscribers);

module.exports = router;
