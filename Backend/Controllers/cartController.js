const mongoose = require("mongoose");
const Cart = require("../Models/cart");
const Product = require("../Models/product");
const AppError = require("../utils/AppError");
const { sendSuccess } = require("../utils/apiResponse");

const MAX_CART_RETRIES = 3;

const hasDuplicateEntries = (items = []) => {
    const seen = new Set();
    for (const item of items) {
        const key = `${String(item.product)}:${String(item.variantId)}`;
        if (seen.has(key)) return true;
        seen.add(key);
    }
    return false;
};

const mergeDuplicateItems = (items = []) => {
    const mergedMap = new Map();
    for (const item of items) {
        const key = `${String(item.product)}:${String(item.variantId)}`;
        const existing = mergedMap.get(key);
        if (existing) {
            existing.quantity += item.quantity;
        } else {
            mergedMap.set(key, {
                product: item.product,
                variantId: item.variantId,
                quantity: item.quantity
            });
        }
    }
    return Array.from(mergedMap.values());
};

/**
 * Ensures a Cart document exists for the user (E11000-safe).
 */
const getOrCreateCart = async (userId) => {
    let cart = await Cart.findOne({ user: userId });
    if (cart) return cart;

    try {
        cart = await Cart.create({ user: userId, items: [] });
        return cart;
    } catch (error) {
        if (error.code === 11000) {
            return Cart.findOne({ user: userId });
        }
        throw error;
    }
};

/**
 * Normalizes any legacy duplicate (product, variantId) entries in Cart using __v optimistic concurrency.
 */
const normalizeCartDuplicates = async (cart) => {
    if (!cart || !hasDuplicateEntries(cart.items)) {
        return cart;
    }

    let current = cart;
    for (let attempt = 0; attempt < MAX_CART_RETRIES; attempt += 1) {
        if (!hasDuplicateEntries(current.items)) {
            return current;
        }

        const mergedItems = mergeDuplicateItems(current.items);
        const updated = await Cart.findOneAndUpdate(
            { _id: current._id, __v: current.__v },
            { $set: { items: mergedItems }, $inc: { __v: 1 } },
            { returnDocument: "after" }
        );

        if (updated) {
            return updated;
        }

        current = await Cart.findById(current._id);
        if (!current) break;
    }

    return current;
};

/**
 * Builds the server-calculated cart response (never trusting client prices).
 */
const buildCartResponseData = async (cart) => {
    if (!cart || !cart.items || cart.items.length === 0) {
        return { items: [], subtotal: 0 };
    }

    const productIds = [...new Set(cart.items.map((item) => String(item.product)))];
    const products = await Product.find({ _id: { $in: productIds }, isActive: true })
        .select("name slug images variants isActive")
        .lean();

    const productMap = new Map(products.map((p) => [String(p._id), p]));

    let subtotal = 0;
    const responseItems = [];

    for (const item of cart.items) {
        const product = productMap.get(String(item.product));
        if (!product) continue;

        const variant = (product.variants || []).find(
            (v) => String(v._id) === String(item.variantId)
        );
        if (!variant) continue;

        const lineTotal = variant.price * item.quantity;
        subtotal += lineTotal;

        responseItems.push({
            productId: product._id,
            variantId: variant._id,
            name: product.name,
            slug: product.slug,
            image: product.images && product.images.length > 0 ? product.images[0] : null,
            size: variant.size,
            sku: variant.sku,
            unitPrice: variant.price,
            stock: variant.stock,
            quantity: item.quantity,
            lineTotal
        });
    }

    return { items: responseItems, subtotal };
};

const validateActiveProductVariant = async (productId, variantId) => {
    if (!mongoose.Types.ObjectId.isValid(productId) || !mongoose.Types.ObjectId.isValid(variantId)) {
        throw new AppError("Invalid productId or variantId", 400, "INVALID_ID");
    }

    const product = await Product.findOne({ _id: productId, isActive: true });
    if (!product) {
        throw new AppError("Product not found or inactive", 404, "NOT_FOUND");
    }

    const variant = product.variants.id(variantId);
    if (!variant) {
        throw new AppError("Product variant not found", 404, "NOT_FOUND");
    }

    return { product, variant };
};

/**
 * GET /api/cart
 */
const getCart = async (req, res, next) => {
    try {
        let cart = await Cart.findOne({ user: req.userId });
        cart = await normalizeCartDuplicates(cart);

        const data = await buildCartResponseData(cart);
        return sendSuccess(res, {
            statusCode: 200,
            message: "Cart fetched successfully",
            data
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * POST /api/cart/items
 * Concurrency-safe add-to-cart using __v optimistic locking, $elemMatch/$not guards, and stock validation.
 */
const addToCart = async (req, res, next) => {
    try {
        const { productId, variantId, quantity = 1 } = req.body;

        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new AppError("quantity must be a positive integer >= 1", 400, "VALIDATION_ERROR");
        }

        const { variant } = await validateActiveProductVariant(productId, variantId);

        if (quantity > variant.stock) {
            throw new AppError(
                `Only ${variant.stock} units available in stock`,
                400,
                "INSUFFICIENT_STOCK"
            );
        }

        let updatedCart = null;

        for (let attempt = 0; attempt < MAX_CART_RETRIES; attempt += 1) {
            let cart = await getOrCreateCart(req.userId);
            cart = await normalizeCartDuplicates(cart);

            const existingEntry = cart.items.find(
                (i) => String(i.product) === String(productId) && String(i.variantId) === String(variantId)
            );

            if (existingEntry) {
                if (existingEntry.quantity + quantity > variant.stock) {
                    throw new AppError(
                        `Only ${variant.stock} units available in stock`,
                        400,
                        "INSUFFICIENT_STOCK"
                    );
                }

                updatedCart = await Cart.findOneAndUpdate(
                    {
                        _id: cart._id,
                        __v: cart.__v,
                        items: {
                            $elemMatch: {
                                product: productId,
                                variantId,
                                quantity: { $lte: variant.stock - quantity }
                            }
                        }
                    },
                    {
                        $inc: {
                            "items.$.quantity": quantity,
                            __v: 1
                        }
                    },
                    { returnDocument: "after" }
                );
            } else {
                updatedCart = await Cart.findOneAndUpdate(
                    {
                        _id: cart._id,
                        __v: cart.__v,
                        items: {
                            $not: {
                                $elemMatch: { product: productId, variantId }
                            }
                        }
                    },
                    {
                        $push: {
                            items: { product: productId, variantId, quantity }
                        },
                        $inc: { __v: 1 }
                    },
                    { returnDocument: "after" }
                );
            }

            if (updatedCart) {
                break;
            }
        }

        if (!updatedCart) {
            throw new AppError(
                "Cart was modified concurrently. Please try again.",
                409,
                "CART_CONFLICT"
            );
        }

        const data = await buildCartResponseData(updatedCart);
        return sendSuccess(res, {
            statusCode: 200,
            message: "Item added to cart successfully",
            data
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * PATCH /api/cart/items/:productId/:variantId
 * Sets exact quantity (>= 1; 0 is rejected) using __v optimistic concurrency.
 */
const updateCartItemQuantity = async (req, res, next) => {
    try {
        const { productId, variantId } = req.params;
        const { quantity } = req.body;

        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new AppError(
                "quantity must be a positive integer >= 1 (use DELETE to remove item)",
                400,
                "VALIDATION_ERROR"
            );
        }

        const { variant } = await validateActiveProductVariant(productId, variantId);

        if (quantity > variant.stock) {
            throw new AppError(
                `Only ${variant.stock} units available in stock`,
                400,
                "INSUFFICIENT_STOCK"
            );
        }

        let updatedCart = null;

        for (let attempt = 0; attempt < MAX_CART_RETRIES; attempt += 1) {
            let cart = await Cart.findOne({ user: req.userId });
            if (!cart) {
                throw new AppError("Cart item not found", 404, "NOT_FOUND");
            }

            cart = await normalizeCartDuplicates(cart);

            const hasItem = cart.items.some(
                (i) => String(i.product) === String(productId) && String(i.variantId) === String(variantId)
            );
            if (!hasItem) {
                throw new AppError("Cart item not found", 404, "NOT_FOUND");
            }

            updatedCart = await Cart.findOneAndUpdate(
                {
                    _id: cart._id,
                    __v: cart.__v,
                    items: { $elemMatch: { product: productId, variantId } }
                },
                {
                    $set: { "items.$.quantity": quantity },
                    $inc: { __v: 1 }
                },
                { returnDocument: "after" }
            );

            if (updatedCart) {
                break;
            }
        }

        if (!updatedCart) {
            throw new AppError(
                "Cart was modified concurrently. Please try again.",
                409,
                "CART_CONFLICT"
            );
        }

        const data = await buildCartResponseData(updatedCart);
        return sendSuccess(res, {
            statusCode: 200,
            message: "Cart item updated successfully",
            data
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * DELETE /api/cart/items/:productId/:variantId
 */
const removeCartItem = async (req, res, next) => {
    try {
        const { productId, variantId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(productId) || !mongoose.Types.ObjectId.isValid(variantId)) {
            throw new AppError("Invalid productId or variantId", 400, "INVALID_ID");
        }

        const updatedCart = await Cart.findOneAndUpdate(
            { user: req.userId },
            {
                $pull: { items: { product: productId, variantId } },
                $inc: { __v: 1 }
            },
            { returnDocument: "after" }
        );

        const data = await buildCartResponseData(updatedCart);
        return sendSuccess(res, {
            statusCode: 200,
            message: "Item removed from cart",
            data
        });
    } catch (error) {
        return next(error);
    }
};

/**
 * DELETE /api/cart
 */
const clearCart = async (req, res, next) => {
    try {
        await Cart.findOneAndUpdate(
            { user: req.userId },
            { $set: { items: [] }, $inc: { __v: 1 } }
        );

        return sendSuccess(res, {
            statusCode: 200,
            message: "Cart cleared successfully",
            data: { items: [], subtotal: 0 }
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    getCart,
    addToCart,
    updateCartItemQuantity,
    removeCartItem,
    clearCart,
    buildCartResponseData
};
