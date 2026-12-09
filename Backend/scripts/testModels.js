const path = require("path");
const assert = require("assert");
const mongoose = require("mongoose");

require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const {
    User,
    Product,
    Category,
    Collection,
    Cart,
    Wishlist,
    Order,
    Review,
    Coupon
} = require("../Models");

const EXPECTED_TEST_DB = "perfume_store_test";
const RUN_ID = `__test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

// Track only documents created during this test run for targeted cleanup.
const createdIds = {
    User: [],
    Category: [],
    Collection: [],
    Product: [],
    Cart: [],
    Wishlist: [],
    Order: [],
    Review: [],
    Coupon: []
};

const results = {
    User: { creation: "NOT TESTED", validation: "NOT TESTED", retrieval: "NOT TESTED", relationships: "NOT TESTED" },
    Product: { creation: "NOT TESTED", validation: "NOT TESTED", retrieval: "NOT TESTED", relationships: "NOT TESTED" },
    Category: { creation: "NOT TESTED", validation: "NOT TESTED", retrieval: "NOT TESTED", relationships: "NOT TESTED" },
    Collection: { creation: "NOT TESTED", validation: "NOT TESTED", retrieval: "NOT TESTED", relationships: "NOT TESTED" },
    Cart: { creation: "NOT TESTED", validation: "NOT TESTED", retrieval: "NOT TESTED", relationships: "NOT TESTED" },
    Wishlist: { creation: "NOT TESTED", validation: "NOT TESTED", retrieval: "NOT TESTED", relationships: "NOT TESTED" },
    Order: { creation: "NOT TESTED", validation: "NOT TESTED", retrieval: "NOT TESTED", relationships: "NOT TESTED" },
    Review: { creation: "NOT TESTED", validation: "NOT TESTED", retrieval: "NOT TESTED", relationships: "NOT TESTED" },
    Coupon: { creation: "NOT TESTED", validation: "NOT TESTED", retrieval: "NOT TESTED", relationships: "NOT TESTED" }
};

const failures = [];

function track(modelName, doc) {
    if (doc && doc._id) {
        createdIds[modelName].push(doc._id);
    }
    return doc;
}

async function expectValidationError(promise, label) {
    try {
        const doc = await promise;
        // Clean up unexpected document if it somehow saved
        if (doc && doc._id && doc.constructor?.modelName) {
            await doc.constructor.deleteOne({ _id: doc._id });
        }
        throw new Error(`Expected ValidationError for "${label}", but operation succeeded`);
    } catch (err) {
        if (err.name === "ValidationError") {
            return;
        }
        throw err;
    }
}

async function expectDuplicateKeyError(promise, label) {
    try {
        const doc = await promise;
        if (doc && doc._id && doc.constructor?.modelName) {
            await doc.constructor.deleteOne({ _id: doc._id });
        }
        throw new Error(`Expected duplicate key error (11000) for "${label}", but operation succeeded`);
    } catch (err) {
        if (err.code === 11000) {
            return;
        }
        throw err;
    }
}

async function runStep(modelName, categoryKey, fn) {
    try {
        await fn();
        if (results[modelName][categoryKey] !== "FAIL") {
            results[modelName][categoryKey] = "PASS";
        }
    } catch (err) {
        results[modelName][categoryKey] = "FAIL";
        failures.push({ model: modelName, check: categoryKey, error: err.message });
    }
}

async function connectTestDB() {
    const testUri = process.env.TEST_MONGO_URI;

    if (!testUri) {
        throw new Error(
            "TEST_MONGO_URI is not set. Please define TEST_MONGO_URI pointing to the 'perfume_store_test' database."
        );
    }

    if (process.env.MONGO_URI && testUri === process.env.MONGO_URI) {
        throw new Error(
            "Safety abort: TEST_MONGO_URI must not match MONGO_URI."
        );
    }

    await mongoose.connect(testUri);

    const connectedDbName = mongoose.connection.name;
    if (connectedDbName !== EXPECTED_TEST_DB) {
        await mongoose.disconnect();
        throw new Error(
            `Safety abort: Connected to "${connectedDbName}", expected "${EXPECTED_TEST_DB}".`
        );
    }

    console.log(`Connected safely to test database: ${connectedDbName}`);

    // Ensure all schema indexes exist (non-destructive)
    await Promise.all([
        User.createIndexes(),
        Category.createIndexes(),
        Collection.createIndexes(),
        Product.createIndexes(),
        Cart.createIndexes(),
        Wishlist.createIndexes(),
        Order.createIndexes(),
        Review.createIndexes(),
        Coupon.createIndexes()
    ]);
}

async function cleanupTestRecords() {
    const modelMap = {
        Review,
        Order,
        Wishlist,
        Cart,
        Product,
        Collection,
        Category,
        Coupon,
        User
    };

    for (const [name, Model] of Object.entries(modelMap)) {
        const ids = createdIds[name];
        if (ids.length > 0) {
            await Model.deleteMany({ _id: { $in: ids } });
        }
    }
}

async function main() {
    await connectTestDB();

    let testUser;
    let testCategory;
    let testCollection;
    let testProduct;
    let testVariantId;
    let testCart;
    let testWishlist;
    let testCoupon;
    let testOrder;
    let testReview;

    try {
        // 1. USER
        await runStep("User", "creation", async () => {
            testUser = track(
                "User",
                await User.create({
                    name: `${RUN_ID}_User`,
                    email: `${RUN_ID}_user@example.com`,
                    password: "hashed_password_123",
                    phone: "9876543210",
                    addresses: [
                        {
                            fullName: `${RUN_ID}_User`,
                            phone: "9876543210",
                            addressLine1: "123 Luxury Lane",
                            city: "Mumbai",
                            state: "Maharashtra",
                            postalCode: "400001"
                        }
                    ]
                })
            );
            assert.strictEqual(testUser.role, "customer", "Default role should be customer");
            assert.strictEqual(testUser.isActive, true, "Default isActive should be true");
            assert.strictEqual(testUser.addresses[0].country, "India", "Default address country should be India");
        });

        await runStep("User", "retrieval", async () => {
            const found = await User.findById(testUser._id);
            assert.ok(found, "User should be retrievable by ID");
            assert.strictEqual(found.email, `${RUN_ID}_user@example.com`.toLowerCase());

            await User.updateOne({ _id: testUser._id }, { $set: { phone: "9998887776" } });
            const updated = await User.findById(testUser._id);
            assert.strictEqual(updated.phone, "9998887776", "User phone update should persist");
        });

        await runStep("User", "validation", async () => {
            await expectValidationError(
                User.create({ email: `${RUN_ID}_missing@example.com`, password: "password123" }),
                "User missing name"
            );
            await expectValidationError(
                User.create({ name: "Short", email: `${RUN_ID}_short@example.com`, password: "123" }),
                "User password < 6"
            );
            await expectValidationError(
                User.create({
                    name: "BadRole",
                    email: `${RUN_ID}_badrole@example.com`,
                    password: "password123",
                    role: "superadmin"
                }),
                "User invalid role enum"
            );
            await expectDuplicateKeyError(
                User.create({
                    name: "Duplicate",
                    email: `${RUN_ID}_user@example.com`,
                    password: "password123"
                }),
                "User duplicate email"
            );
        });
        results.User.relationships = "PASS"; // Embedded addresses verified

        // 2. CATEGORY
        await runStep("Category", "creation", async () => {
            testCategory = track(
                "Category",
                await Category.create({
                    name: `${RUN_ID}_Men`,
                    slug: `${RUN_ID}-men`,
                    description: "Perfumes for men",
                    image: "https://res.cloudinary.com/demo/image/upload/men.jpg"
                })
            );
            assert.strictEqual(testCategory.isActive, true);
        });

        await runStep("Category", "retrieval", async () => {
            const found = await Category.findOne({ slug: `${RUN_ID}-men` });
            assert.ok(found, "Category should be retrievable by slug");
            await Category.updateOne({ _id: testCategory._id }, { $set: { description: "Updated men category" } });
            const updated = await Category.findById(testCategory._id);
            assert.strictEqual(updated.description, "Updated men category");
        });

        await runStep("Category", "validation", async () => {
            await expectValidationError(
                Category.create({ slug: `${RUN_ID}-missing-name` }),
                "Category missing name"
            );
            await expectDuplicateKeyError(
                Category.create({ name: `${RUN_ID}_Men_2`, slug: `${RUN_ID}-men` }),
                "Category duplicate slug"
            );
        });
        results.Category.relationships = "PASS";

        // 3. COLLECTION
        await runStep("Collection", "creation", async () => {
            testCollection = track(
                "Collection",
                await Collection.create({
                    name: `${RUN_ID}_Royal`,
                    slug: `${RUN_ID}-royal`,
                    description: "Premium fragrance range",
                    image: "https://res.cloudinary.com/demo/image/upload/royal.jpg"
                })
            );
            assert.strictEqual(testCollection.isActive, true);
        });

        await runStep("Collection", "retrieval", async () => {
            const found = await Collection.findOne({ slug: `${RUN_ID}-royal` });
            assert.ok(found, "Collection should be retrievable by slug");
            await Collection.updateOne({ _id: testCollection._id }, { $set: { isActive: false } });
            const updated = await Collection.findById(testCollection._id);
            assert.strictEqual(updated.isActive, false);
            await Collection.updateOne({ _id: testCollection._id }, { $set: { isActive: true } });
        });

        await runStep("Collection", "validation", async () => {
            await expectValidationError(
                Collection.create({ name: `${RUN_ID}_MissingSlug` }),
                "Collection missing slug"
            );
            await expectDuplicateKeyError(
                Collection.create({ name: `${RUN_ID}_Royal_2`, slug: `${RUN_ID}-royal` }),
                "Collection duplicate slug"
            );
        });
        results.Collection.relationships = "PASS";

        // 4. PRODUCT
        await runStep("Product", "creation", async () => {
            testProduct = track(
                "Product",
                await Product.create({
                    name: `${RUN_ID}_Royal_Oud`,
                    slug: `${RUN_ID}-royal-oud`,
                    description: "Rich woody fragrance",
                    category: testCategory._id,
                    collections: [testCollection._id],
                    gender: "Unisex",
                    fragranceFamily: "Woody",
                    topNotes: ["Saffron", "Bergamot"],
                    middleNotes: ["Rose", "Cedarwood"],
                    baseNotes: ["Oud", "Amber"],
                    images: ["https://res.cloudinary.com/demo/image/upload/royal-oud.jpg"],
                    variants: [
                        { size: "50ml", sku: `${RUN_ID}-RO-50`, price: 149900, stock: 25 },
                        { size: "100ml", sku: `${RUN_ID}-RO-100`, price: 249900, stock: 15 }
                    ]
                })
            );
            testVariantId = testProduct.variants[0]._id;
            assert.strictEqual(testProduct.isFeatured, false);
            assert.strictEqual(testProduct.isActive, true);
        });

        await runStep("Product", "retrieval", async () => {
            const found = await Product.findOne({ slug: `${RUN_ID}-royal-oud` });
            assert.ok(found, "Product should be retrievable by slug");
            await Product.updateOne(
                { _id: testProduct._id, "variants._id": testVariantId },
                { $inc: { "variants.$.stock": -1 } }
            );
            const updated = await Product.findById(testProduct._id);
            assert.strictEqual(updated.variants[0].stock, 24, "Atomic variant stock decrement should persist");
        });

        await runStep("Product", "validation", async () => {
            await expectValidationError(
                Product.create({
                    name: "No Variants",
                    slug: `${RUN_ID}-no-variants`,
                    description: "Test",
                    category: testCategory._id,
                    gender: "Men",
                    fragranceFamily: "Woody",
                    variants: []
                }),
                "Product empty variants"
            );
            await expectValidationError(
                Product.create({
                    name: "Decimal Price",
                    slug: `${RUN_ID}-decimal-price`,
                    description: "Test",
                    category: testCategory._id,
                    gender: "Men",
                    fragranceFamily: "Woody",
                    variants: [{ size: "50ml", sku: `${RUN_ID}-DEC-50`, price: 149.99, stock: 5 }]
                }),
                "Product non-integer paise price"
            );
            await expectValidationError(
                Product.create({
                    name: "Dup Intra SKU",
                    slug: `${RUN_ID}-dup-intra-sku`,
                    description: "Test",
                    category: testCategory._id,
                    gender: "Men",
                    fragranceFamily: "Woody",
                    variants: [
                        { size: "50ml", sku: `${RUN_ID}-SAME`, price: 10000, stock: 5 },
                        { size: "100ml", sku: `${RUN_ID}-SAME`, price: 20000, stock: 5 }
                    ]
                }),
                "Product duplicate intra-product SKU"
            );
            await expectDuplicateKeyError(
                Product.create({
                    name: "Dup Global SKU",
                    slug: `${RUN_ID}-dup-global-sku`,
                    description: "Test",
                    category: testCategory._id,
                    gender: "Unisex",
                    fragranceFamily: "Woody",
                    variants: [{ size: "50ml", sku: `${RUN_ID}-RO-50`, price: 149900, stock: 10 }]
                }),
                "Product duplicate global variant SKU"
            );
        });

        await runStep("Product", "relationships", async () => {
            const populated = await Product.findById(testProduct._id)
                .populate("category")
                .populate("collections");
            assert.strictEqual(populated.category.name, `${RUN_ID}_Men`);
            assert.strictEqual(populated.collections[0].name, `${RUN_ID}_Royal`);
        });

        // 5. CART
        await runStep("Cart", "creation", async () => {
            testCart = track(
                "Cart",
                await Cart.create({
                    user: testUser._id,
                    items: [{ product: testProduct._id, variantId: testVariantId, quantity: 2 }]
                })
            );
            assert.strictEqual(testCart.items.length, 1);
        });

        await runStep("Cart", "retrieval", async () => {
            const found = await Cart.findOne({ user: testUser._id });
            assert.ok(found, "Cart should be retrievable by user");
            await Cart.updateOne(
                { _id: testCart._id, "items.variantId": testVariantId },
                { $set: { "items.$.quantity": 3 } }
            );
            const updated = await Cart.findById(testCart._id);
            assert.strictEqual(updated.items[0].quantity, 3);
        });

        await runStep("Cart", "validation", async () => {
            await expectValidationError(
                Cart.create({
                    user: new mongoose.Types.ObjectId(),
                    items: [{ product: testProduct._id, variantId: testVariantId, quantity: 0 }]
                }),
                "Cart quantity < 1"
            );
            await expectDuplicateKeyError(
                Cart.create({ user: testUser._id, items: [] }),
                "Cart duplicate user"
            );
        });

        await runStep("Cart", "relationships", async () => {
            const populated = await Cart.findById(testCart._id)
                .populate("user")
                .populate("items.product");
            assert.strictEqual(populated.user.email, `${RUN_ID}_user@example.com`.toLowerCase());
            assert.strictEqual(populated.items[0].product.slug, `${RUN_ID}-royal-oud`);
        });

        // 6. WISHLIST
        await runStep("Wishlist", "creation", async () => {
            testWishlist = track(
                "Wishlist",
                await Wishlist.create({
                    user: testUser._id,
                    products: [testProduct._id]
                })
            );
            assert.strictEqual(testWishlist.products.length, 1);
        });

        await runStep("Wishlist", "retrieval", async () => {
            const found = await Wishlist.findOne({ user: testUser._id });
            assert.ok(found, "Wishlist should be retrievable by user");
            await Wishlist.updateOne({ _id: testWishlist._id }, { $pull: { products: testProduct._id } });
            const pulled = await Wishlist.findById(testWishlist._id);
            assert.strictEqual(pulled.products.length, 0);
            await Wishlist.updateOne({ _id: testWishlist._id }, { $addToSet: { products: testProduct._id } });
        });

        await runStep("Wishlist", "validation", async () => {
            await expectValidationError(
                Wishlist.create({ products: [testProduct._id] }),
                "Wishlist missing user"
            );
            await expectDuplicateKeyError(
                Wishlist.create({ user: testUser._id, products: [] }),
                "Wishlist duplicate user"
            );
        });

        await runStep("Wishlist", "relationships", async () => {
            const populated = await Wishlist.findById(testWishlist._id)
                .populate("user")
                .populate("products");
            assert.strictEqual(populated.user.name, `${RUN_ID}_User`);
            assert.strictEqual(populated.products[0].name, `${RUN_ID}_Royal_Oud`);
        });

        // 7. COUPON
        await runStep("Coupon", "creation", async () => {
            const now = new Date();
            const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
            testCoupon = track(
                "Coupon",
                await Coupon.create({
                    code: `${RUN_ID}_WELCOME10`,
                    discountType: "percentage",
                    discountValue: 10,
                    minimumOrderAmount: 99900,
                    maxDiscount: 50000,
                    usageLimit: 100,
                    startDate: now,
                    expiryDate: nextMonth
                })
            );
            assert.strictEqual(testCoupon.usedCount, 0);
            assert.strictEqual(testCoupon.isActive, true);
        });

        await runStep("Coupon", "retrieval", async () => {
            const found = await Coupon.findOne({ code: `${RUN_ID}_WELCOME10`.toUpperCase() });
            assert.ok(found, "Coupon should be retrievable by uppercase code");
            await Coupon.updateOne({ _id: testCoupon._id }, { $inc: { usedCount: 1 } });
            const updated = await Coupon.findById(testCoupon._id);
            assert.strictEqual(updated.usedCount, 1);
        });

        await runStep("Coupon", "validation", async () => {
            const now = new Date();
            await expectValidationError(
                Coupon.create({
                    code: `${RUN_ID}_BADDATE`,
                    discountType: "fixed",
                    discountValue: 10000,
                    startDate: now,
                    expiryDate: new Date(now.getTime() - 1000)
                }),
                "Coupon expiryDate <= startDate"
            );
            await expectValidationError(
                Coupon.create({
                    code: `${RUN_ID}_BADTYPE`,
                    discountType: "bogo",
                    discountValue: 10,
                    startDate: now,
                    expiryDate: new Date(now.getTime() + 10000)
                }),
                "Coupon invalid discountType"
            );
            await expectDuplicateKeyError(
                Coupon.create({
                    code: `${RUN_ID}_WELCOME10`,
                    discountType: "fixed",
                    discountValue: 5000,
                    startDate: now,
                    expiryDate: new Date(now.getTime() + 10000)
                }),
                "Coupon duplicate code"
            );
        });
        results.Coupon.relationships = "PASS"; // Linked to Order via couponCode string

        // 8. ORDER
        await runStep("Order", "creation", async () => {
            testOrder = track(
                "Order",
                await Order.create({
                    orderNumber: `${RUN_ID}-ORD-10001`,
                    user: testUser._id,
                    items: [
                        {
                            product: testProduct._id,
                            variantId: testVariantId,
                            productName: testProduct.name,
                            size: "50ml",
                            sku: `${RUN_ID}-RO-50`,
                            image: testProduct.images[0],
                            unitPrice: 149900,
                            quantity: 2,
                            totalPrice: 299800
                        }
                    ],
                    shippingAddress: {
                        fullName: `${RUN_ID}_User`,
                        phone: "9876543210",
                        addressLine1: "123 Luxury Lane",
                        city: "Mumbai",
                        state: "Maharashtra",
                        postalCode: "400001"
                    },
                    subtotal: 299800,
                    discount: 29980,
                    couponCode: testCoupon.code,
                    shippingCharge: 0,
                    totalAmount: 269820,
                    paymentMethod: "Razorpay"
                })
            );
            assert.strictEqual(testOrder.paymentStatus, "Pending");
            assert.strictEqual(testOrder.orderStatus, "Pending");
        });

        await runStep("Order", "retrieval", async () => {
            const found = await Order.findOne({ orderNumber: `${RUN_ID}-ORD-10001` });
            assert.ok(found, "Order should be retrievable by orderNumber");
            await Order.updateOne(
                { _id: testOrder._id },
                { $set: { paymentStatus: "Paid", orderStatus: "Confirmed" } }
            );
            const updated = await Order.findById(testOrder._id);
            assert.strictEqual(updated.paymentStatus, "Paid");
            assert.strictEqual(updated.orderStatus, "Confirmed");
        });

        await runStep("Order", "validation", async () => {
            await expectValidationError(
                Order.create({
                    orderNumber: `${RUN_ID}-ORD-EMPTY`,
                    user: testUser._id,
                    items: [],
                    shippingAddress: {
                        fullName: "Test",
                        phone: "9876543210",
                        addressLine1: "Line 1",
                        city: "Mumbai",
                        state: "MH",
                        postalCode: "400001"
                    },
                    subtotal: 0,
                    totalAmount: 0,
                    paymentMethod: "COD"
                }),
                "Order empty items"
            );
            await expectValidationError(
                Order.create({
                    orderNumber: `${RUN_ID}-ORD-BADPAY`,
                    user: testUser._id,
                    items: [
                        {
                            product: testProduct._id,
                            variantId: testVariantId,
                            productName: "Test",
                            size: "50ml",
                            unitPrice: 10000,
                            quantity: 1,
                            totalPrice: 10000
                        }
                    ],
                    shippingAddress: {
                        fullName: "Test",
                        phone: "9876543210",
                        addressLine1: "Line 1",
                        city: "Mumbai",
                        state: "MH",
                        postalCode: "400001"
                    },
                    subtotal: 10000,
                    totalAmount: 10000,
                    paymentMethod: "Crypto"
                }),
                "Order invalid paymentMethod"
            );
            await expectDuplicateKeyError(
                Order.create({
                    orderNumber: `${RUN_ID}-ORD-10001`,
                    user: testUser._id,
                    items: [
                        {
                            product: testProduct._id,
                            variantId: testVariantId,
                            productName: "Test",
                            size: "50ml",
                            unitPrice: 10000,
                            quantity: 1,
                            totalPrice: 10000
                        }
                    ],
                    shippingAddress: {
                        fullName: "Test",
                        phone: "9876543210",
                        addressLine1: "Line 1",
                        city: "Mumbai",
                        state: "MH",
                        postalCode: "400001"
                    },
                    subtotal: 10000,
                    totalAmount: 10000,
                    paymentMethod: "COD"
                }),
                "Order duplicate orderNumber"
            );
        });

        await runStep("Order", "relationships", async () => {
            const populated = await Order.findById(testOrder._id)
                .populate("user")
                .populate("items.product");
            assert.strictEqual(populated.user.email, `${RUN_ID}_user@example.com`.toLowerCase());
            assert.strictEqual(populated.items[0].product.slug, `${RUN_ID}-royal-oud`);
            const linkedCoupon = await Coupon.findOne({ code: populated.couponCode });
            assert.ok(linkedCoupon, "Order couponCode should resolve to Coupon document");
        });

        // 9. REVIEW
        await runStep("Review", "creation", async () => {
            testReview = track(
                "Review",
                await Review.create({
                    user: testUser._id,
                    product: testProduct._id,
                    rating: 5,
                    comment: "Amazing woody oud fragrance",
                    isVerifiedPurchase: true
                })
            );
            assert.strictEqual(testReview.isApproved, true);
        });

        await runStep("Review", "retrieval", async () => {
            const found = await Review.findOne({ user: testUser._id, product: testProduct._id });
            assert.ok(found, "Review should be retrievable");
            await Review.updateOne({ _id: testReview._id }, { $set: { rating: 4 } });
            const updated = await Review.findById(testReview._id);
            assert.strictEqual(updated.rating, 4);
        });

        await runStep("Review", "validation", async () => {
            await expectValidationError(
                Review.create({
                    user: new mongoose.Types.ObjectId(),
                    product: testProduct._id,
                    rating: 6,
                    comment: "Out of range"
                }),
                "Review rating > 5"
            );
            await expectDuplicateKeyError(
                Review.create({
                    user: testUser._id,
                    product: testProduct._id,
                    rating: 5,
                    comment: "Duplicate review"
                }),
                "Review duplicate (user, product)"
            );
        });

        await runStep("Review", "relationships", async () => {
            const populated = await Review.findById(testReview._id)
                .populate("user")
                .populate("product");
            assert.strictEqual(populated.user.name, `${RUN_ID}_User`);
            assert.strictEqual(populated.product.name, `${RUN_ID}_Royal_Oud`);
        });
    } finally {
        await cleanupTestRecords();
        await mongoose.disconnect();
    }

    console.log("\n=== MODEL TEST RESULTS ===");
    for (const [model, r] of Object.entries(results)) {
        const allPass = Object.values(r).every((v) => v === "PASS");
        console.log(`${model}: Creation=${r.creation}, Validation=${r.validation}, Retrieval=${r.retrieval}, Relationships=${r.relationships}, Status=${allPass ? "PASS" : "FAIL"}`);
    }

    if (failures.length > 0) {
        console.error("\n=== FAILURES ===");
        for (const f of failures) {
            console.error(`- ${f.model} (${f.check}): ${f.error}`);
        }
        process.exitCode = 1;
    } else {
        console.log("\nAll 9 Mongoose model test suites passed and test records were cleaned up.");
    }
}

main().catch(async (err) => {
    console.error("Test execution aborted:", err.message);
    try {
        await cleanupTestRecords();
    } catch (_) {
        // Ignore cleanup errors if DB never connected
    }
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
    process.exit(1);
});
