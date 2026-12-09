const express = require("express");
const authMiddleware = require("../Middleware/authmiddleware");
const {
    updateProfile,
    getAddresses,
    addAddress,
    updateAddress,
    deleteAddress
} = require("../Controllers/userController");

const router = express.Router();

router.use(authMiddleware);

router.patch("/profile", updateProfile);
router.get("/addresses", getAddresses);
router.post("/addresses", addAddress);
router.put("/addresses/:addressId", updateAddress);
router.delete("/addresses/:addressId", deleteAddress);

module.exports = router;
