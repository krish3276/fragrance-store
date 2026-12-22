const express = require("express");
const { publicFormLimiter } = require("../Middleware/rateLimitMiddleware");
const {
    getPublicContent,
    getPublicSettings,
    submitContact,
    subscribeNewsletter,
    unsubscribeNewsletter
} = require("../Controllers/storefrontController");

const router = express.Router();

router.get("/content", getPublicContent);
router.get("/settings", getPublicSettings);
router.post("/contact", publicFormLimiter, submitContact);
router.post("/newsletter/subscribe", publicFormLimiter, subscribeNewsletter);
router.post("/newsletter/unsubscribe", publicFormLimiter, unsubscribeNewsletter);

module.exports = router;
