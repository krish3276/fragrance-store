const mongoose = require("mongoose");
const Category = require("../Models/category");
const Product = require("../Models/product");
const AppError = require("../utils/AppError");
const { validateMediaUrl } = require("../utils/mediaValidation");
const { sendSuccess } = require("../utils/apiResponse");

const listCategories = async (req, res, next) => {
    try {
        const categories = await Category.find({ isActive: true }).sort({ name: 1 });
        return sendSuccess(res, {
            statusCode: 200,
            message: "Categories fetched successfully",
            data: { categories }
        });
    } catch (error) {
        return next(error);
    }
};

const getCategoryBySlug = async (req, res, next) => {
    try {
        const category = await Category.findOne({
            slug: String(req.params.slug).trim().toLowerCase(),
            isActive: true
        });

        if (!category) {
            throw new AppError("Category not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Category fetched successfully",
            data: { category }
        });
    } catch (error) {
        return next(error);
    }
};

const adminListCategories = async (req, res, next) => {
    try {
        const categories = await Category.find().sort({ createdAt: -1 });
        return sendSuccess(res, {
            statusCode: 200,
            message: "Categories fetched successfully",
            data: { categories }
        });
    } catch (error) {
        return next(error);
    }
};

const createCategory = async (req, res, next) => {
    try {
        const { name, slug, description, image, isActive } = req.body;
        if (!name || !slug) {
            throw new AppError("name and slug are required", 400, "VALIDATION_ERROR");
        }

        const sanitizedImage =
            image !== undefined ? validateMediaUrl(image, "image") : undefined;

        const category = await Category.create({
            name: String(name).trim(),
            slug: String(slug).trim().toLowerCase(),
            description: description !== undefined ? String(description).trim() : undefined,
            image: sanitizedImage || undefined,
            isActive: isActive !== undefined ? Boolean(isActive) : true
        });

        return sendSuccess(res, {
            statusCode: 201,
            message: "Category created successfully",
            data: { category }
        });
    } catch (error) {
        return next(error);
    }
};

const updateCategory = async (req, res, next) => {
    try {
        const { categoryId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(categoryId)) {
            throw new AppError("Invalid categoryId", 400, "INVALID_ID");
        }

        const updates = {};
        if (req.body.name !== undefined) updates.name = String(req.body.name).trim();
        if (req.body.slug !== undefined) updates.slug = String(req.body.slug).trim().toLowerCase();
        if (req.body.description !== undefined) updates.description = String(req.body.description).trim();
        if (req.body.image !== undefined) updates.image = validateMediaUrl(req.body.image, "image");
        if (req.body.isActive !== undefined) updates.isActive = Boolean(req.body.isActive);

        const category = await Category.findByIdAndUpdate(
            categoryId,
            { $set: updates },
            { returnDocument: "after", runValidators: true }
        );

        if (!category) {
            throw new AppError("Category not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Category updated successfully",
            data: { category }
        });
    } catch (error) {
        return next(error);
    }
};

const deleteCategory = async (req, res, next) => {
    try {
        const { categoryId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(categoryId)) {
            throw new AppError("Invalid categoryId", 400, "INVALID_ID");
        }

        const isReferenced = await Product.exists({ category: categoryId });
        if (isReferenced) {
            throw new AppError(
                "Cannot delete category because one or more products reference it",
                409,
                "CATEGORY_IN_USE"
            );
        }

        const deleted = await Category.findByIdAndDelete(categoryId);
        if (!deleted) {
            throw new AppError("Category not found", 404, "NOT_FOUND");
        }

        return sendSuccess(res, {
            statusCode: 200,
            message: "Category deleted successfully",
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    listCategories,
    getCategoryBySlug,
    adminListCategories,
    createCategory,
    updateCategory,
    deleteCategory
};
