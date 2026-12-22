const mongoose = require("mongoose");
const Collection = require("../Models/collection");
const AppError = require("../utils/AppError");
const { validateMediaUrl } = require("../utils/mediaValidation");
const { sendSuccess } = require("../utils/apiResponse");

const listCollections = async (req, res, next) => {
    try {
        const collections = await Collection.find({ isActive: true }).sort({ name: 1 });
        return sendSuccess(res, {
            statusCode: 200,
            message: "Collections fetched successfully",
            data: { collections }
        });
    } catch (error) {
        return next(error);
    }
};

const getCollectionBySlug = async (req, res, next) => {
    try {
        const collection = await Collection.findOne({
            slug: String(req.params.slug).trim().toLowerCase(),
            isActive: true
        });

        if (!collection) {
            throw new AppError("Collection not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Collection fetched successfully",
            data: { collection }
        });
    } catch (error) {
        return next(error);
    }
};

const adminListCollections = async (req, res, next) => {
    try {
        const collections = await Collection.find().sort({ createdAt: -1 });
        return sendSuccess(res, {
            statusCode: 200,
            message: "Collections fetched successfully",
            data: { collections }
        });
    } catch (error) {
        return next(error);
    }
};

const createCollection = async (req, res, next) => {
    try {
        const { name, slug, description, image, isActive } = req.body;
        if (!name || !slug) {
            throw new AppError("name and slug are required", 400, "VALIDATION_ERROR");
        }

        const sanitizedImage =
            image !== undefined ? validateMediaUrl(image, "image") : undefined;

        const collection = await Collection.create({
            name: String(name).trim(),
            slug: String(slug).trim().toLowerCase(),
            description: description !== undefined ? String(description).trim() : undefined,
            image: sanitizedImage || undefined,
            isActive: isActive !== undefined ? Boolean(isActive) : true
        });

        return sendSuccess(res, {
            statusCode: 201,
            message: "Collection created successfully",
            data: { collection }
        });
    } catch (error) {
        return next(error);
    }
};

const updateCollection = async (req, res, next) => {
    try {
        const { collectionId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(collectionId)) {
            throw new AppError("Invalid collectionId", 400, "INVALID_ID");
        }

        const updates = {};
        if (req.body.name !== undefined) updates.name = String(req.body.name).trim();
        if (req.body.slug !== undefined) updates.slug = String(req.body.slug).trim().toLowerCase();
        if (req.body.description !== undefined) updates.description = String(req.body.description).trim();
        if (req.body.image !== undefined) updates.image = validateMediaUrl(req.body.image, "image");
        if (req.body.isActive !== undefined) updates.isActive = Boolean(req.body.isActive);

        const collection = await Collection.findByIdAndUpdate(
            collectionId,
            { $set: updates },
            { returnDocument: "after", runValidators: true }
        );

        if (!collection) {
            throw new AppError("Collection not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Collection updated successfully",
            data: { collection }
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * DELETE /api/admin/collections/:collectionId
 * Soft-deactivates the collection (isActive: false) per approved policy.
 */
const deleteCollection = async (req, res, next) => {
    try {
        const { collectionId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(collectionId)) {
            throw new AppError("Invalid collectionId", 400, "INVALID_ID");
        }

        const collection = await Collection.findByIdAndUpdate(
            collectionId,
            { $set: { isActive: false } },
            { returnDocument: "after" }
        );

        if (!collection) {
            throw new AppError("Collection not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Collection soft-deactivated successfully",
            data: { collection }
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    listCollections,
    getCollectionBySlug,
    adminListCollections,
    createCollection,
    updateCollection,
    deleteCollection
};
