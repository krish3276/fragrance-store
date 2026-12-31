const mongoose = require("mongoose");
const User = require("../Models/user");
const Counter = require("../Models/counter");
const AppError = require("../utils/AppError");
const { sendSuccess } = require("../utils/apiResponse");
const {
    parsePagination,
    buildMeta,
    escapeRegex,
    parseSingleString,
    parseEnumParam,
    parseBooleanParam
} = require("../utils/pagination");
const { runInTransaction } = require("../utils/transaction");

const SAFE_USER_SELECT = "-password -resetPasswordToken -resetPasswordExpires";

const requireString = (value, fieldName, { allowEmpty = false } = {}) => {
    if (typeof value !== "string") {
        throw new AppError(`${fieldName} must be a string`, 400, "VALIDATION_ERROR");
    }
    const trimmed = value.trim();
    if (!allowEmpty && !trimmed) {
        throw new AppError(`${fieldName} cannot be empty`, 400, "VALIDATION_ERROR");
    }
    return trimmed;
};

const optionalString = (value, fieldName) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "string") {
        throw new AppError(`${fieldName} must be a string`, 400, "VALIDATION_ERROR");
    }
    const trimmed = value.trim();
    return trimmed || undefined;
};

const validateAddressPayload = (body) => {
    const addressLine1 = requireString(body.addressLine1, "addressLine1");
    const city = requireString(body.city, "city");
    const state = requireString(body.state, "state");
    const postalCode = requireString(body.postalCode, "postalCode");
    return { addressLine1, city, state, postalCode };
};

/**
 * PATCH /api/users/profile
 * Updates only name and phone for the authenticated user.
 */
const updateProfile = async (req, res, next) => {
    try {
        const updates = {};

        if (req.body.name !== undefined) {
            updates.name = requireString(req.body.name, "Name");
        }

        if (req.body.phone !== undefined) {
            updates.phone = requireString(req.body.phone, "Phone", { allowEmpty: true });
        }

        const user = await User.findByIdAndUpdate(
            req.userId,
            { $set: updates },
            { returnDocument: "after", runValidators: true }
        ).select(SAFE_USER_SELECT);

        if (!user) {
            throw new AppError("User not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Profile updated successfully",
            data: { user }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/users/addresses
 */
const getAddresses = async (req, res) => {
    return sendSuccess(res, {
        statusCode: 200,
        message: "Addresses fetched successfully",
        data: { addresses: req.user.addresses || [] }
    });
};

/**
 * POST /api/users/addresses
 * Adds an embedded address; atomically unsets other isDefault flags if isDefault is true.
 */
const addAddress = async (req, res, next) => {
    try {
        const { addressLine1, city, state, postalCode } = validateAddressPayload(req.body);

        const newAddress = {
            fullName: optionalString(req.body.fullName, "fullName"),
            phone: optionalString(req.body.phone, "phone"),
            addressLine1,
            addressLine2: optionalString(req.body.addressLine2, "addressLine2"),
            city,
            state,
            postalCode,
            country: optionalString(req.body.country, "country") || "India",
            label: optionalString(req.body.label, "label") || "Home",
            isDefault: Boolean(req.body.isDefault)
        };

        const updatedUser = await runInTransaction(async (session) => {
            if (newAddress.isDefault) {
                await User.updateOne(
                    { _id: req.userId },
                    { $set: { "addresses.$[].isDefault": false } },
                    { session }
                );
            }

            return User.findByIdAndUpdate(
                req.userId,
                { $push: { addresses: newAddress } },
                { returnDocument: "after", runValidators: true, session }
            ).select("addresses");
        });

        if (!updatedUser) {
            throw new AppError("User not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 201,
            message: "Address added successfully",
            data: { addresses: updatedUser.addresses }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PUT /api/users/addresses/:addressId
 * Updates an embedded address; atomically unsets other isDefault flags if isDefault is true.
 */
const updateAddress = async (req, res, next) => {
    try {
        const { addressId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(addressId)) {
            throw new AppError("Invalid addressId", 400, "INVALID_ID");
        }

        const allowedFields = [
            "fullName",
            "phone",
            "addressLine1",
            "addressLine2",
            "city",
            "state",
            "postalCode",
            "country",
            "label",
            "isDefault"
        ];

        const updatedUser = await runInTransaction(async (session) => {
            const user = await User.findById(req.userId).session(session);
            if (!user) {
                throw new AppError("User not found", 404, "NOT_FOUND");
            }

            const targetAddress = user.addresses.id(addressId);
            if (!targetAddress) {
                throw new AppError("Address not found", 404, "NOT_FOUND");
            }

            if (req.body.isDefault === true) {
                user.addresses.forEach((addr) => {
                    addr.isDefault = String(addr._id) === String(addressId);
                });
            }

            for (const field of allowedFields) {
                if (req.body[field] !== undefined) {
                    if (field === "isDefault") {
                        targetAddress.isDefault = Boolean(req.body.isDefault);
                    } else {
                        targetAddress[field] = requireString(req.body[field], field, {
                            allowEmpty: field === "addressLine2" || field === "fullName" || field === "phone"
                        });
                    }
                }
            }

            await user.save({ session });
            return user;
        });

        return sendSuccess(res, {
            statusCode: 200,
            message: "Address updated successfully",
            data: { addresses: updatedUser.addresses }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * DELETE /api/users/addresses/:addressId
 */
const deleteAddress = async (req, res, next) => {
    try {
        const { addressId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(addressId)) {
            throw new AppError("Invalid addressId", 400, "INVALID_ID");
        }

        const updatedUser = await User.findOneAndUpdate(
            { _id: req.userId, "addresses._id": addressId },
            { $pull: { addresses: { _id: addressId } } },
            { returnDocument: "after" }
        ).select("addresses");

        if (!updatedUser) {
            throw new AppError("Address not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Address deleted successfully",
            data: { addresses: updatedUser.addresses }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/users
 */
const adminListUsers = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const filter = {};

        if (req.query.role !== undefined && req.query.role !== "") {
            filter.role = parseEnumParam(req.query.role, ["customer", "admin"], "role");
        }

        if (req.query.isActive !== undefined && req.query.isActive !== "") {
            filter.isActive = parseBooleanParam(req.query.isActive, "isActive");
        }

        const searchStr = parseSingleString(req.query.search, "search");
        if (searchStr) {
            const regex = new RegExp(escapeRegex(searchStr), "i");
            filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
        }

        const [users, total] = await Promise.all([
            User.find(filter)
                .select(SAFE_USER_SELECT)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            User.countDocuments(filter)
        ]);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Users fetched successfully",
            data: { users },
            meta: buildMeta(page, limit, total)
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * GET /api/admin/users/:userId
 */
const adminGetUser = async (req, res, next) => {
    try {
        const { userId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            throw new AppError("Invalid userId", 400, "INVALID_ID");
        }

        const user = await User.findById(userId).select(SAFE_USER_SELECT);
        if (!user) {
            throw new AppError("User not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "User fetched successfully",
            data: { user }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PATCH /api/admin/users/:userId/status
 * Activates or deactivates a user with idempotency, self-deactivation protection,
 * and a transactional Counter lock to prevent deactivating the last active admin.
 */
const adminUpdateUserStatus = async (req, res, next) => {
    try {
        const { userId } = req.params;
        const { isActive } = req.body;

        if (!mongoose.Types.ObjectId.isValid(userId)) {
            throw new AppError("Invalid userId", 400, "INVALID_ID");
        }

        if (typeof isActive !== "boolean") {
            throw new AppError("isActive must be a boolean", 400, "VALIDATION_ERROR");
        }

        if (String(userId) === String(req.userId)) {
            throw new AppError(
                "Administrators cannot deactivate or modify their own active status here",
                400,
                "CANNOT_DEACTIVATE_SELF"
            );
        }

        const existingTarget = await User.findById(userId).select(SAFE_USER_SELECT);
        if (!existingTarget) {
            throw new AppError("User not found", 404, "NOT_FOUND");
        }

        // Idempotent no-op when status is already unchanged
        if (existingTarget.isActive === isActive) {
            return sendSuccess(res, {
                statusCode: 200,
                message: "User status is already up to date",
                data: { user: existingTarget }
            });
        }

        const updatedUser = await runInTransaction(async (session) => {
            // Serialize concurrent admin status updates on a shared lock document
            await Counter.findOneAndUpdate(
                { name: "admin_status_lock" },
                { $inc: { seq: 1 } },
                { upsert: true, returnDocument: "after", session }
            );

            const targetUser = await User.findById(userId).select(SAFE_USER_SELECT).session(session);
            if (!targetUser) {
                throw new AppError("User not found", 404, "NOT_FOUND");
            }

            if (targetUser.isActive === isActive) {
                return targetUser;
            }

            if (targetUser.role === "admin" && isActive === false) {
                const remainingActiveAdmins = await User.countDocuments({
                    role: "admin",
                    isActive: { $ne: false },
                    _id: { $ne: userId }
                }).session(session);

                if (remainingActiveAdmins < 1) {
                    throw new AppError(
                        "Cannot deactivate the last active administrator",
                        409,
                        "CANNOT_DEACTIVATE_LAST_ADMIN"
                    );
                }
            }

            return User.findByIdAndUpdate(
                userId,
                {
                    $set: { isActive },
                    $inc: { tokenVersion: 1 }
                },
                { returnDocument: "after", session }
            ).select(SAFE_USER_SELECT);
        });

        return sendSuccess(res, {
            statusCode: 200,
            message: `User ${isActive ? "activated" : "deactivated"} successfully`,
            data: { user: updatedUser }
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    updateProfile,
    getAddresses,
    addAddress,
    updateAddress,
    deleteAddress,
    adminListUsers,
    adminGetUser,
    adminUpdateUserStatus
};
