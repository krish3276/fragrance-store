const express = require("express");
const { listCollections, getCollectionBySlug } = require("../Controllers/collectionController");

const router = express.Router();

router.get("/", listCollections);
router.get("/:slug", getCollectionBySlug);

module.exports = router;
