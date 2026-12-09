const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const adminMiddleware = require("../Middleware/adminMiddleware");
const {
    adminListCollections,
    createCollection,
    updateCollection,
    deleteCollection
} = require("../Controllers/collectionController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/", adminListCollections);
router.post("/", createCollection);
router.put("/:collectionId", updateCollection);
router.delete("/:collectionId", deleteCollection);

module.exports = router;
