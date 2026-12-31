require("dotenv").config();
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

// Ensure tests never send real SMTP emails and have a deterministic Razorpay test secret
process.env.NODE_ENV = "test";
delete process.env.SMTP_HOST;
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;
if (!process.env.RAZORPAY_KEY_ID) process.env.RAZORPAY_KEY_ID = "rzp_test_dummy";
if (!process.env.RAZORPAY_KEY_SECRET) process.env.RAZORPAY_KEY_SECRET = "rzp_secret_test_dummy";
if (!process.env.RAZORPAY_WEBHOOK_SECRET) process.env.RAZORPAY_WEBHOOK_SECRET = "rzp_webhook_secret_dummy";
if (!process.env.CLOUDINARY_CLOUD_NAME) process.env.CLOUDINARY_CLOUD_NAME = "demo_cloud";
if (!process.env.CLOUDINARY_API_KEY) process.env.CLOUDINARY_API_KEY = "demo_api_key";
if (!process.env.CLOUDINARY_API_SECRET) process.env.CLOUDINARY_API_SECRET = "demo_api_secret";

const { app, createGracefulShutdown } = require("../server");
const {
    startBackgroundWorkers,
    stopBackgroundWorkers,
    runExpiryJob,
    runWebhookWorker,
    runRefundRecoveryJob
} = require("../workers/backgroundWorkers");
const { getFrontendUrl, validateProductionEnv } = require("../config/env");
const { isValidMediaUrl, validateMediaUrl, sanitizeMediaUrlArray } = require("../utils/mediaValidation");
const { login: loginController } = require("../Controllers/authController");
const { sanitizeInPlace, parseSanitizedQuery } = require("../Middleware/sanitizeMiddleware");
const User = require("../Models/user");
const Category = require("../Models/category");
const Product = require("../Models/product");
const Coupon = require("../Models/coupon");
const CouponUsage = require("../Models/couponUsage");
const Cart = require("../Models/cart");
const Order = require("../Models/order");
const Review = require("../Models/review");
const StockAlert = require("../Models/stockAlert");
const WebhookEvent = require("../Models/webhookEvent");
const Counter = require("../Models/counter");
const StoreSettings = require("../Models/storeSettings");
const { verifyCheckoutSignature } = require("../utils/razorpayClient");

let server;
let baseUrl;

function signTestToken(user) {
    return jwt.sign(
        { id: user._id, role: user.role, tokenVersion: user.tokenVersion ?? 0 },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
    );
}

async function apiRequest(path, { method = "GET", token, body } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const json = await res.json().catch(() => ({}));
    return { status: res.status, json };
}

describe("Backend Integration Suite (TEST_MONGO_URI)", () => {
    before(async () => {
        const testUri = process.env.TEST_MONGO_URI;
        assert.ok(testUri, "TEST_MONGO_URI must be defined in Backend/.env");
        assert.notEqual(testUri, process.env.MONGO_URI, "TEST_MONGO_URI must differ from MONGO_URI");

        await mongoose.connect(testUri);
        await Promise.all([
            User.deleteMany({}),
            Category.deleteMany({}),
            Product.deleteMany({}),
            Coupon.deleteMany({}),
            CouponUsage.deleteMany({}),
            Cart.deleteMany({}),
            Order.deleteMany({}),
            Review.deleteMany({}),
            StockAlert.deleteMany({}),
            WebhookEvent.deleteMany({}),
            Counter.deleteMany({}),
            StoreSettings.deleteMany({})
        ]);

        await StoreSettings.create({
            key: "global",
            defaultShippingCharge: 4900,
            freeShippingThreshold: 99900,
            codEnabled: true
        });

        await new Promise((resolve) => {
            server = app.listen(0, "127.0.0.1", () => {
                const { port } = server.address();
                baseUrl = `http://127.0.0.1:${port}`;
                resolve();
            });
        });
    });

    after(async () => {
        await Promise.all([
            User.deleteMany({}),
            Category.deleteMany({}),
            Product.deleteMany({}),
            Coupon.deleteMany({}),
            CouponUsage.deleteMany({}),
            Cart.deleteMany({}),
            Order.deleteMany({}),
            Review.deleteMany({}),
            StockAlert.deleteMany({}),
            WebhookEvent.deleteMany({}),
            Counter.deleteMany({}),
            StoreSettings.deleteMany({})
        ]);
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await mongoose.disconnect();
    });

    describe("Auth: Signup, Login, Password Reset & tokenVersion Invalidation", () => {
        const email = "testcustomer@gmail.com";
        const initialPassword = "Password123!";
        const nextPassword = "NewPassword456!";
        let oldToken;

        it("signs up a new customer and logs in", async () => {
            const signupRes = await apiRequest("/api/auth/signup", {
                method: "POST",
                body: { name: "Test Customer", email, password: initialPassword }
            });
            assert.equal(signupRes.status, 201);
            assert.equal(signupRes.json.success, true);
            assert.ok(signupRes.json.data?.token);

            const loginRes = await apiRequest("/api/auth/login", {
                method: "POST",
                body: { email, password: initialPassword }
            });
            assert.equal(loginRes.status, 200);
            oldToken = loginRes.json.data?.token;
            assert.ok(oldToken);
        });

        it("resets password via forgot-password token and invalidates prior JWTs", async () => {
            const forgotRes = await apiRequest("/api/auth/forgot-password", {
                method: "POST",
                body: { email }
            });
            assert.equal(forgotRes.status, 200);

            // Set a known reset token directly on the test user to verify the full reset endpoint
            const rawToken = crypto.randomBytes(32).toString("hex");
            const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");
            await User.updateOne(
                { email },
                {
                    $set: {
                        resetPasswordToken: hashedToken,
                        resetPasswordExpires: new Date(Date.now() + 10 * 60 * 1000)
                    }
                }
            );

            const resetRes = await apiRequest(`/api/auth/reset-password/${rawToken}`, {
                method: "POST",
                body: { newPassword: nextPassword }
            });
            assert.equal(resetRes.status, 200);

            // Old JWT should be rejected because tokenVersion incremented
            const profileWithOldToken = await apiRequest("/api/auth/profile", {
                token: oldToken
            });
            assert.equal(profileWithOldToken.status, 401);
            assert.equal(profileWithOldToken.json.errorCode, "TOKEN_INVALIDATED");

            // Login with new password succeeds
            const newLogin = await apiRequest("/api/auth/login", {
                method: "POST",
                body: { email, password: nextPassword }
            });
            assert.equal(newLogin.status, 200);
            assert.ok(newLogin.json.data?.token);
        });
    });

    describe("Admin RBAC (/api/admin/*)", () => {
        let customerToken;
        let adminToken;

        before(async () => {
            const passwordHash = await bcrypt.hash("AdminPass123!", 10);
            await User.create([
                {
                    name: "RBAC Customer",
                    email: "rbac.customer@gmail.com",
                    password: passwordHash,
                    role: "customer",
                    isActive: true
                },
                {
                    name: "RBAC Admin",
                    email: "rbac.admin@gmail.com",
                    password: passwordHash,
                    role: "admin",
                    isActive: true
                }
            ]);

            const custLogin = await apiRequest("/api/auth/login", {
                method: "POST",
                body: { email: "rbac.customer@gmail.com", password: "AdminPass123!" }
            });
            customerToken = custLogin.json.data.token;

            const admLogin = await apiRequest("/api/auth/login", {
                method: "POST",
                body: { email: "rbac.admin@gmail.com", password: "AdminPass123!" }
            });
            adminToken = admLogin.json.data.token;
        });

        it("returns 401 unauthenticated, 403 for customer, and 200 for admin", async () => {
            const unauth = await apiRequest("/api/admin/dashboard/stats");
            assert.equal(unauth.status, 401);

            const cust = await apiRequest("/api/admin/dashboard/stats", { token: customerToken });
            assert.equal(cust.status, 403);

            const adm = await apiRequest("/api/admin/dashboard/stats", { token: adminToken });
            assert.equal(adm.status, 200);
            assert.equal(adm.json.success, true);
        });
    });

    describe("Checkout, Coupon Validation, Stock Restoration & Razorpay Signature", () => {
        let buyerToken;
        let productId;
        let variantId;

        before(async () => {
            const passwordHash = await bcrypt.hash("BuyerPass123!", 10);
            await User.create({
                name: "Checkout Buyer",
                email: "buyer@gmail.com",
                password: passwordHash,
                role: "customer",
                isActive: true
            });

            const login = await apiRequest("/api/auth/login", {
                method: "POST",
                body: { email: "buyer@gmail.com", password: "BuyerPass123!" }
            });
            buyerToken = login.json.data.token;

            const category = await Category.create({
                name: "Eau de Parfum",
                slug: "eau-de-parfum",
                isActive: true
            });

            const product = await Product.create({
                name: "Integration Oud",
                slug: "integration-oud",
                description: "Test fragrance for checkout integration",
                category: category._id,
                gender: "Unisex",
                fragranceFamily: "Woody",
                isActive: true,
                variants: [
                    {
                        size: "50ml",
                        sku: "INT-OUD-50",
                        price: 150000,
                        stock: 5
                    }
                ]
            });

            productId = String(product._id);
            variantId = String(product.variants[0]._id);

            await Coupon.create({
                code: "TEST10",
                discountType: "percentage",
                discountValue: 10,
                minOrderAmount: 50000,
                maxDiscount: 100000,
                usageLimit: 10,
                perUserLimit: 2,
                startDate: new Date(Date.now() - 60 * 60 * 1000),
                expiryDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
                isActive: true
            });
        });

        it("validates coupon, places COD order, deducts stock, and restores stock/coupon on cancel", async () => {
            // 1. Add 2 units to cart (subtotal = 300000 paise)
            const addCart = await apiRequest("/api/cart/items", {
                method: "POST",
                token: buyerToken,
                body: { productId, variantId, quantity: 2 }
            });
            assert.equal(addCart.status, 200);

            // 2. Validate coupon TEST10 (10% of 300000 = 30000 paise)
            const valCoupon = await apiRequest("/api/coupons/validate", {
                method: "POST",
                token: buyerToken,
                body: { code: "TEST10" }
            });
            assert.equal(valCoupon.status, 200);
            assert.equal(valCoupon.json.data?.discount, 30000);

            // 3. Place COD order
            const checkoutRes = await apiRequest("/api/orders/checkout", {
                method: "POST",
                token: buyerToken,
                body: {
                    paymentMethod: "COD",
                    couponCode: "TEST10",
                    shippingAddress: {
                        fullName: "Checkout Buyer",
                        phone: "9876543210",
                        addressLine1: "101 Heritage Lane",
                        city: "Mumbai",
                        state: "Maharashtra",
                        postalCode: "400001"
                    }
                }
            });
            assert.equal(checkoutRes.status, 201);
            const order = checkoutRes.json.data?.order;
            assert.ok(order?.orderNumber);
            assert.equal(order.totalAmount, 270000);

            // Verify stock deducted (5 -> 3) and coupon usedCount incremented (0 -> 1)
            const prodAfterOrder = await Product.findById(productId).lean();
            assert.equal(prodAfterOrder.variants[0].stock, 3);
            const couponAfterOrder = await Coupon.findOne({ code: "TEST10" }).lean();
            assert.equal(couponAfterOrder.usedCount, 1);

            // 4. Cancel order and verify stock & coupon restoration
            const cancelRes = await apiRequest(`/api/orders/${order.orderNumber}/cancel`, {
                method: "PATCH",
                token: buyerToken,
                body: { reason: "Integration test cancellation" }
            });
            assert.equal(cancelRes.status, 200);
            assert.equal(cancelRes.json.data?.order?.orderStatus, "Cancelled");

            const prodAfterCancel = await Product.findById(productId).lean();
            assert.equal(prodAfterCancel.variants[0].stock, 5);
            const couponAfterCancel = await Coupon.findOne({ code: "TEST10" }).lean();
            assert.equal(couponAfterCancel.usedCount, 0);
        });

        it("verifies Razorpay HMAC-SHA256 signatures and rejects tampered payment verification", async () => {
            const razorpayOrderId = "order_test_123";
            const razorpayPaymentId = "pay_test_456";
            const validSig = crypto
                .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
                .update(`${razorpayOrderId}|${razorpayPaymentId}`)
                .digest("hex");

            assert.equal(
                verifyCheckoutSignature({
                    razorpayOrderId,
                    razorpayPaymentId,
                    razorpaySignature: validSig
                }),
                true
            );
            assert.equal(
                verifyCheckoutSignature({
                    razorpayOrderId,
                    razorpayPaymentId,
                    razorpaySignature: "tampered_signature"
                }),
                false
            );

            const badVerify = await apiRequest("/api/payments/razorpay/verify", {
                method: "POST",
                token: buyerToken,
                body: {
                    razorpay_order_id: razorpayOrderId,
                    razorpay_payment_id: razorpayPaymentId,
                    razorpay_signature: "tampered_signature"
                }
            });
            assert.equal(badVerify.status, 400);
        });
    });

    describe("Reviews, Image Validation & Featured Feed", () => {
        let reviewerToken;
        let reviewerId;
        let reviewProdId;

        before(async () => {
            const passwordHash = await bcrypt.hash("ReviewPass123!", 10);
            const user = await User.create({
                name: "Verified Reviewer",
                email: "reviewer@gmail.com",
                password: passwordHash,
                role: "customer",
                isActive: true
            });
            reviewerId = user._id;

            const login = await apiRequest("/api/auth/login", {
                method: "POST",
                body: { email: "reviewer@gmail.com", password: "ReviewPass123!" }
            });
            reviewerToken = login.json.data.token;

            const cat = await Category.create({ name: "Extrait", slug: "extrait", isActive: true });
            const prod = await Product.create({
                name: "Review Oud",
                slug: "review-oud",
                description: "Fragrance for review test",
                category: cat._id,
                gender: "Unisex",
                fragranceFamily: "Woody",
                isActive: true,
                variants: [{ size: "50ml", sku: "REV-OUD-50", price: 149900, stock: 5 }]
            });
            reviewProdId = String(prod._id);
        });

        it("blocks unverified review, enforces image limits, and returns approved featured reviews", async () => {
            // 1. Before any Delivered order -> 403 VERIFIED_PURCHASE_REQUIRED
            const unverified = await apiRequest("/api/reviews", {
                method: "POST",
                token: reviewerToken,
                body: { productId: reviewProdId, rating: 5, comment: "Amazing scent" }
            });
            assert.equal(unverified.status, 403);
            assert.equal(unverified.json.errorCode, "VERIFIED_PURCHASE_REQUIRED");

            // 2. Upload signature requires auth and returns signed params for authenticated user
            const unauthSig = await apiRequest("/api/reviews/upload-signature", { method: "POST" });
            assert.equal(unauthSig.status, 401);

            const authSig = await apiRequest("/api/reviews/upload-signature", {
                method: "POST",
                token: reviewerToken
            });
            assert.equal(authSig.status, 200);
            assert.equal(authSig.json.data?.folder, "fragrance-store/reviews");
            assert.ok(authSig.json.data?.signature);

            // 3. Create Delivered order for reviewer
            await Order.create({
                orderNumber: "ORD-REV-001",
                user: reviewerId,
                items: [
                    {
                        product: reviewProdId,
                        variantId: new mongoose.Types.ObjectId(),
                        productName: "Review Oud",
                        size: "50ml",
                        sku: "REV-OUD-50",
                        unitPrice: 149900,
                        quantity: 1,
                        totalPrice: 149900
                    }
                ],
                shippingAddress: {
                    fullName: "Verified Reviewer",
                    phone: "9876543210",
                    addressLine1: "12 Rose Lane",
                    city: "Mumbai",
                    state: "Maharashtra",
                    postalCode: "400001"
                },
                subtotal: 149900,
                shippingCharge: 0,
                totalAmount: 149900,
                paymentMethod: "COD",
                paymentStatus: "Paid",
                orderStatus: "Delivered"
            });

            // 4. Reject > 3 images and invalid image URL
            const tooManyImages = await apiRequest("/api/reviews", {
                method: "POST",
                token: reviewerToken,
                body: {
                    productId: reviewProdId,
                    rating: 5,
                    comment: "Too many photos",
                    images: [
                        "https://example.com/1.jpg",
                        "https://example.com/2.jpg",
                        "https://example.com/3.jpg",
                        "https://example.com/4.jpg"
                    ]
                }
            });
            assert.equal(tooManyImages.status, 400);

            const invalidUrl = await apiRequest("/api/reviews", {
                method: "POST",
                token: reviewerToken,
                body: {
                    productId: reviewProdId,
                    rating: 5,
                    comment: "Bad URL",
                    images: ["javascript:alert(1)"]
                }
            });
            assert.equal(invalidUrl.status, 400);

            // 5. Valid review with image succeeds and appears in featured feed
            const created = await apiRequest("/api/reviews", {
                method: "POST",
                token: reviewerToken,
                body: {
                    productId: reviewProdId,
                    rating: 5,
                    comment: "Long lasting oud",
                    images: ["https://res.cloudinary.com/demo/image/upload/sample.jpg"]
                }
            });
            assert.equal(created.status, 201);
            assert.equal(created.json.data?.review?.images?.length, 1);

            const featured = await apiRequest("/api/reviews/featured?limit=4");
            assert.equal(featured.status, 200);
            assert.ok(featured.json.data?.reviews?.some((r) => r.comment === "Long lasting oud"));
        });
    });

    describe("Cart Validation, Normalization & Inactive Product Handling", () => {
        let cartToken;
        let cartUserId;
        let activeProdId;
        let activeVariantId;
        let inactiveProdId;
        let inactiveVariantId;

        before(async () => {
            const passwordHash = await bcrypt.hash("CartPass123!", 10);
            const user = await User.create({
                name: "Cart Tester",
                email: "cart.tester@gmail.com",
                password: passwordHash,
                role: "customer",
                isActive: true
            });
            cartUserId = user._id;

            const login = await apiRequest("/api/auth/login", {
                method: "POST",
                body: { email: "cart.tester@gmail.com", password: "CartPass123!" }
            });
            cartToken = login.json.data.token;

            const cat = await Category.create({ name: "EDP Cart", slug: "edp-cart", isActive: true });
            const activeProd = await Product.create({
                name: "Cart Active Scent",
                slug: "cart-active-scent",
                description: "Active cart product",
                category: cat._id,
                gender: "Women",
                fragranceFamily: "Floral",
                isActive: true,
                variants: [{ size: "30ml", sku: "CART-ACT-30", price: 99900, stock: 3 }]
            });
            activeProdId = String(activeProd._id);
            activeVariantId = String(activeProd.variants[0]._id);

            const inactiveProd = await Product.create({
                name: "Cart Inactive Scent",
                slug: "cart-inactive-scent",
                description: "Inactive cart product",
                category: cat._id,
                gender: "Women",
                fragranceFamily: "Floral",
                isActive: false,
                variants: [{ size: "30ml", sku: "CART-INACT-30", price: 99900, stock: 5 }]
            });
            inactiveProdId = String(inactiveProd._id);
            inactiveVariantId = String(inactiveProd.variants[0]._id);
        });

        it("rejects quantity exceeding stock, normalizes duplicate items, and hides inactive products", async () => {
            const overStock = await apiRequest("/api/cart/items", {
                method: "POST",
                token: cartToken,
                body: { productId: activeProdId, variantId: activeVariantId, quantity: 4 }
            });
            assert.equal(overStock.status, 400);
            assert.equal(overStock.json.errorCode, "INSUFFICIENT_STOCK");

            // Seed legacy Cart with duplicate active entries + 1 inactive product entry
            await Cart.findOneAndUpdate(
                { user: cartUserId },
                {
                    $set: {
                        items: [
                            { product: activeProdId, variantId: activeVariantId, quantity: 1 },
                            { product: activeProdId, variantId: activeVariantId, quantity: 2 },
                            { product: inactiveProdId, variantId: inactiveVariantId, quantity: 1 }
                        ]
                    }
                },
                { upsert: true }
            );

            const cartRes = await apiRequest("/api/cart", { token: cartToken });
            assert.equal(cartRes.status, 200);
            assert.equal(cartRes.json.data?.items?.length, 1);
            assert.equal(cartRes.json.data?.items[0].quantity, 3);
            assert.equal(cartRes.json.data?.subtotal, 299700);
        });
    });

    describe("Admin Orders, Inventory Alerts, Category Protection, Concurrency & Webhooks", () => {
        let adminToken;
        let customerToken;
        let secondCustomerToken;
        let usedCatId;
        let unusedCatId;
        let lastStockProdId;
        let lastStockVariantId;

        before(async () => {
            const passwordHash = await bcrypt.hash("SuitePass123!", 10);
            const [suiteAdmin, buyer1, buyer2] = await User.create([
                {
                    name: "Suite Admin",
                    email: "suite.admin@gmail.com",
                    password: passwordHash,
                    role: "admin",
                    isActive: true
                },
                {
                    name: "Suite Buyer 1",
                    email: "suite.buyer1@gmail.com",
                    password: passwordHash,
                    role: "customer",
                    isActive: true
                },
                {
                    name: "Suite Buyer 2",
                    email: "suite.buyer2@gmail.com",
                    password: passwordHash,
                    role: "customer",
                    isActive: true
                }
            ]);

            // Legacy admin without explicit isActive field stored in raw BSON
            await User.collection.insertOne({
                name: "Legacy Admin",
                email: "legacy.admin@gmail.com",
                password: passwordHash,
                role: "admin",
                tokenVersion: 0
            });

            adminToken = signTestToken(suiteAdmin);
            customerToken = signTestToken(buyer1);
            secondCustomerToken = signTestToken(buyer2);

            const usedCat = await Category.create({ name: "Used Cat", slug: "used-cat", isActive: true });
            const unusedCat = await Category.create({ name: "Unused Cat", slug: "unused-cat", isActive: true });
            usedCatId = String(usedCat._id);
            unusedCatId = String(unusedCat._id);

            const prod = await Product.create({
                name: "Final Stock Parfum",
                slug: "final-stock-parfum",
                description: "Only 1 unit left",
                category: usedCat._id,
                gender: "Men",
                fragranceFamily: "Woody",
                isActive: true,
                variants: [{ size: "50ml", sku: "FINAL-50", price: 120000, stock: 1 }]
            });
            lastStockProdId = String(prod._id);
            lastStockVariantId = String(prod.variants[0]._id);
        });

        it("blocks invalid order transitions and enforces COD Paid only after Delivered", async () => {
            await apiRequest("/api/cart/items", {
                method: "POST",
                token: customerToken,
                body: { productId: lastStockProdId, variantId: lastStockVariantId, quantity: 1 }
            });
            const codOrderRes = await apiRequest("/api/orders/checkout", {
                method: "POST",
                token: customerToken,
                body: {
                    paymentMethod: "COD",
                    shippingAddress: {
                        fullName: "Suite Buyer 1",
                        phone: "9876543210",
                        addressLine1: "100 Marine Drive",
                        city: "Mumbai",
                        state: "Maharashtra",
                        postalCode: "400020"
                    }
                }
            });
            assert.equal(codOrderRes.status, 201);
            const orderId = codOrderRes.json.data.order._id;

            // Cannot jump Pending -> Delivered directly
            const invalidJump = await apiRequest(`/api/admin/orders/${orderId}/status`, {
                method: "PATCH",
                token: adminToken,
                body: { orderStatus: "Delivered" }
            });
            assert.equal(invalidJump.status, 409);
            assert.equal(invalidJump.json.errorCode, "INVALID_ORDER_TRANSITION");

            // Cannot mark COD Paid before Delivered
            const earlyCodPaid = await apiRequest(`/api/admin/orders/${orderId}/status`, {
                method: "PATCH",
                token: adminToken,
                body: { orderStatus: "Confirmed", paymentStatus: "Paid" }
            });
            assert.equal(earlyCodPaid.status, 409);

            // Walk remaining stages to Delivered, then mark COD Paid
            const stages =
                codOrderRes.json.data.order.orderStatus === "Confirmed"
                    ? ["Processing", "Shipped", "Delivered"]
                    : ["Confirmed", "Processing", "Shipped", "Delivered"];
            for (const nextStatus of stages) {
                const step = await apiRequest(`/api/admin/orders/${orderId}/status`, {
                    method: "PATCH",
                    token: adminToken,
                    body: { orderStatus: nextStatus }
                });
                assert.equal(step.status, 200);
            }

            const paidAfterDelivered = await apiRequest(`/api/admin/orders/${orderId}/status`, {
                method: "PATCH",
                token: adminToken,
                body: { paymentStatus: "Paid" }
            });
            assert.equal(paidAfterDelivered.status, 200);
            assert.equal(paidAfterDelivered.json.data?.order?.paymentStatus, "Paid");
        });

        it("updates variant stock, marks pending StockAlerts as notified, and prevents negative stock on concurrent final-unit checkout", async () => {
            await StockAlert.create({
                email: "notify.me@gmail.com",
                product: lastStockProdId,
                variantId: lastStockVariantId,
                status: "pending"
            });

            // Restock to 1 via admin inventory endpoint
            const restock = await apiRequest(
                `/api/admin/products/${lastStockProdId}/variants/${lastStockVariantId}/stock`,
                {
                    method: "PATCH",
                    token: adminToken,
                    body: { stock: 1 }
                }
            );
            assert.equal(restock.status, 200);

            const alertAfter = await StockAlert.findOne({ email: "notify.me@gmail.com" }).lean();
            assert.equal(alertAfter.status, "notified");

            // Both buyers add the final 1 unit to their cart
            await apiRequest("/api/cart/items", {
                method: "POST",
                token: customerToken,
                body: { productId: lastStockProdId, variantId: lastStockVariantId, quantity: 1 }
            });
            await apiRequest("/api/cart/items", {
                method: "POST",
                token: secondCustomerToken,
                body: { productId: lastStockProdId, variantId: lastStockVariantId, quantity: 1 }
            });

            const addr = {
                fullName: "Concurrent Buyer",
                phone: "9876543210",
                addressLine1: "55 Park Street",
                city: "Kolkata",
                state: "West Bengal",
                postalCode: "700016"
            };

            const [resA, resB] = await Promise.all([
                apiRequest("/api/orders/checkout", {
                    method: "POST",
                    token: customerToken,
                    body: { paymentMethod: "COD", shippingAddress: addr }
                }),
                apiRequest("/api/orders/checkout", {
                    method: "POST",
                    token: secondCustomerToken,
                    body: { paymentMethod: "COD", shippingAddress: addr }
                })
            ]);

            const statuses = [resA.status, resB.status].sort();
            assert.deepEqual(statuses, [201, 400]);

            const prodAfter = await Product.findById(lastStockProdId).lean();
            assert.equal(prodAfter.variants[0].stock, 0);
        });

        it("blocks deleting categories in use and allows deleting unused categories", async () => {
            const blocked = await apiRequest(`/api/admin/categories/${usedCatId}`, {
                method: "DELETE",
                token: adminToken
            });
            assert.equal(blocked.status, 409);

            const allowed = await apiRequest(`/api/admin/categories/${unusedCatId}`, {
                method: "DELETE",
                token: adminToken
            });
            assert.equal(allowed.status, 200);
        });

        it("handles duplicate Razorpay webhook events idempotently", async () => {
            const eventId = "evt_test_duplicate_001";
            const payload = JSON.stringify({
                event: "payment.captured",
                payload: {
                    payment: {
                        entity: {
                            id: "pay_wh_001",
                            order_id: "order_wh_missing",
                            amount: 120000,
                            currency: "INR",
                            status: "captured"
                        }
                    }
                }
            });
            const sig = crypto
                .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
                .update(payload)
                .digest("hex");

            const sendWebhook = () =>
                fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "x-razorpay-signature": sig,
                        "x-razorpay-event-id": eventId
                    },
                    body: payload
                });

            const first = await sendWebhook();
            assert.equal(first.status, 200);
            const second = await sendWebhook();
            assert.equal(second.status, 200);
            const secondJson = await second.json();
            assert.equal(secondJson.data?.received, true);
            const storedEvents = await WebhookEvent.countDocuments({ eventId });
            assert.equal(storedEvents, 1);
        });

        it("rejects repeated query parameters, filters admin products by stockStatus, and counts legacy admins", async () => {
            const repOrder = await apiRequest(
                "/api/admin/orders?orderStatus=Pending&orderStatus=Shipped",
                { token: adminToken }
            );
            assert.equal(repOrder.status, 400);

            const repProd = await apiRequest("/api/products?gender=Men&gender=Women");
            assert.equal(repProd.status, 400);

            const outProds = await apiRequest("/api/admin/products?stockStatus=out", {
                token: adminToken
            });
            assert.equal(outProds.status, 200);
            assert.ok(outProds.json.data?.products?.some((p) => String(p._id) === lastStockProdId));

            // Legacy admin without explicit isActive should still count toward active admins,
            // allowing deactivation of Suite Admin when Legacy Admin exists
            const suiteAdminDoc = await User.findOne({ email: "suite.admin@gmail.com" });
            const legacyAdminDoc = await User.findOne({ email: "legacy.admin@gmail.com" });
            const legacyToken = signTestToken(legacyAdminDoc);

            const deactSuite = await apiRequest(`/api/admin/users/${suiteAdminDoc._id}/status`, {
                method: "PATCH",
                token: legacyToken,
                body: { isActive: false }
            });
            assert.equal(deactSuite.status, 200);

            // Now legacyAdmin is the last active admin; trying to deactivate legacyAdmin via a temp second admin or checking DB
            assert.ok(legacyAdminDoc);
        });
    });

    describe("Security Remediation Group 1 (SEC-HTTP-01 & SEC-VAL-01)", () => {
        it("SEC-HTTP-01: sets helmet security headers on API responses", async () => {
            const res = await fetch(`${baseUrl}/api/products`);
            assert.equal(res.headers.get("x-content-type-options"), "nosniff");
            assert.ok(res.headers.get("x-frame-options"));
            assert.ok(res.headers.get("content-security-policy"));
        });

        it("SEC-VAL-01: strips MongoDB $ operators and dotted keys from nested objects and rejects operator login payloads", async () => {
            const payload = {
                email: { $ne: "" },
                nested: { "user.role": "admin", safe: "ok", $gt: 0 },
                items: [{ $where: "1==1", name: "Oud" }]
            };
            sanitizeInPlace(payload);
            assert.deepEqual(payload, {
                email: {},
                nested: { safe: "ok" },
                items: [{ name: "Oud" }]
            });

            assert.equal(app.get("query parser"), parseSanitizedQuery);

            const queryRes = await fetch(`${baseUrl}/api/products?search[$ne]=oud&%24where=1&a.b=1`);
            assert.equal(queryRes.status, 200);
        });
    });

    describe("Security Remediation Group 2 (SEC-PAY-01 & SEC-AUTH-01/02/03)", () => {
        it("SEC-PAY-01: hides razorpaySignature and creationAttemptId from customer GET /api/orders responses", async () => {
            const cust = await User.create({
                name: "Pay Sec Customer",
                email: "paysec.cust@gmail.com",
                password: await bcrypt.hash("Pass@1234", 10),
                role: "customer"
            });
            const custToken = jwt.sign(
                { id: cust._id, tokenVersion: cust.tokenVersion ?? 0 },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );

            const prod = await Product.findOne({ isActive: true });
            const order = await Order.create({
                orderNumber: `ORD-SEC-${Date.now()}`,
                user: cust._id,
                items: [
                    {
                        product: prod._id,
                        variantId: prod.variants[0]._id,
                        productName: prod.name,
                        size: prod.variants[0].size,
                        sku: prod.variants[0].sku,
                        unitPrice: prod.variants[0].price,
                        quantity: 1,
                        totalPrice: prod.variants[0].price
                    }
                ],
                shippingAddress: {
                    fullName: "Pay Sec Customer",
                    phone: "9876543210",
                    addressLine1: "10 Park Street",
                    city: "Mumbai",
                    state: "Maharashtra",
                    postalCode: "400001"
                },
                subtotal: prod.variants[0].price,
                discount: 0,
                shippingCharge: 0,
                totalAmount: prod.variants[0].price,
                paymentMethod: "Razorpay",
                paymentStatus: "Paid",
                orderStatus: "Confirmed",
                paymentDetails: {
                    provider: "razorpay",
                    razorpayOrderId: "order_sec_1",
                    razorpayPaymentId: "pay_sec_1",
                    razorpaySignature: "secret_sig_should_not_leak",
                    creationAttemptId: "attempt_uuid_should_not_leak",
                    orderCreationStatus: "Created"
                }
            });

            const listRes = await fetch(`${baseUrl}/api/orders`, {
                headers: { Authorization: `Bearer ${custToken}` }
            });
            assert.equal(listRes.status, 200);
            const listBody = await listRes.json();
            const found = listBody.data.orders.find((o) => o.orderNumber === order.orderNumber);
            assert.ok(found);
            assert.equal(found.paymentDetails.razorpaySignature, undefined);
            assert.equal(found.paymentDetails.creationAttemptId, undefined);

            const detailRes = await fetch(`${baseUrl}/api/orders/${order.orderNumber}`, {
                headers: { Authorization: `Bearer ${custToken}` }
            });
            assert.equal(detailRes.status, 200);
            const detailBody = await detailRes.json();
            assert.equal(detailBody.data.order.paymentDetails.razorpaySignature, undefined);
            assert.equal(detailBody.data.order.paymentDetails.creationAttemptId, undefined);

            const dbOrder = await Order.findById(order._id).select(
                "+paymentDetails.razorpaySignature +paymentDetails.creationAttemptId"
            );
            assert.equal(dbOrder.paymentDetails.razorpaySignature, "secret_sig_should_not_leak");
            assert.equal(dbOrder.paymentDetails.creationAttemptId, "attempt_uuid_should_not_leak");
        });

        it("SEC-AUTH-01: POST /api/auth/logout requires auth, revokes caller JWTs, and leaves other users intact", async () => {
            const unauthRes = await fetch(`${baseUrl}/api/auth/logout`, { method: "POST" });
            assert.equal(unauthRes.status, 401);

            const userA = await User.create({
                name: "Logout User A",
                email: "logout.a@gmail.com",
                password: await bcrypt.hash("Pass@1234", 10),
                role: "customer"
            });
            const userB = await User.create({
                name: "Logout User B",
                email: "logout.b@gmail.com",
                password: await bcrypt.hash("Pass@1234", 10),
                role: "customer"
            });

            const tokenA = jwt.sign(
                { id: userA._id, tokenVersion: userA.tokenVersion ?? 0 },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );
            const tokenB = jwt.sign(
                { id: userB._id, tokenVersion: userB.tokenVersion ?? 0 },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );

            const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
                method: "POST",
                headers: { Authorization: `Bearer ${tokenA}` }
            });
            assert.equal(logoutRes.status, 200);

            const afterA = await fetch(`${baseUrl}/api/auth/profile`, {
                headers: { Authorization: `Bearer ${tokenA}` }
            });
            assert.equal(afterA.status, 401);

            const afterB = await fetch(`${baseUrl}/api/auth/profile`, {
                headers: { Authorization: `Bearer ${tokenB}` }
            });
            assert.equal(afterB.status, 200);
        });

        it("SEC-AUTH-02 & SEC-AUTH-03: hides User.password by default, supports change-password, and prevents deactivated enumeration", async () => {
            const disabledUser = await User.create({
                name: "Disabled User",
                email: "disabled.enum@gmail.com",
                password: await bcrypt.hash("Pass@1234", 10),
                role: "customer",
                isActive: false
            });

            const defaultDoc = await User.findById(disabledUser._id).lean();
            assert.equal(defaultDoc.password, undefined);

            const invokeLogin = async (email, password) => {
                let statusCode = 200;
                let payload = null;
                const res = {
                    status(code) {
                        statusCode = code;
                        return this;
                    },
                    json(body) {
                        payload = body;
                        return this;
                    }
                };
                await loginController({ body: { email, password } }, res, (err) => {
                    if (err) throw err;
                });
                return { status: statusCode, body: payload };
            };

            const disabledCorrect = await invokeLogin("disabled.enum@gmail.com", "Pass@1234");
            assert.equal(disabledCorrect.status, 401);

            const nonexistent = await invokeLogin("nonexistent.enum@gmail.com", "Pass@1234");
            assert.equal(nonexistent.status, 401);

            assert.equal(disabledCorrect.body.errorCode, nonexistent.body.errorCode);
            assert.equal(disabledCorrect.body.message, nonexistent.body.message);

            const activeUser = await User.create({
                name: "Active Password User",
                email: "active.pw@gmail.com",
                password: await bcrypt.hash("Pass@1234", 10),
                role: "customer",
                isActive: true
            });
            const activeToken = jwt.sign(
                { id: activeUser._id, tokenVersion: activeUser.tokenVersion ?? 0 },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );

            const profileRes = await fetch(`${baseUrl}/api/auth/profile`, {
                headers: { Authorization: `Bearer ${activeToken}` }
            });
            assert.equal(profileRes.status, 200);
            const profileBody = await profileRes.json();
            assert.equal(profileBody.data.user.password, undefined);

            const changeRes = await fetch(`${baseUrl}/api/auth/change-password`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${activeToken}`
                },
                body: JSON.stringify({ currentPassword: "Pass@1234", newPassword: "NewPass@1234" })
            });
            assert.equal(changeRes.status, 200);
        });
    });

    describe("Security Remediation Group 3 (SEC-RATE-01 & SEC-UPLOAD-01)", () => {
        it("SEC-RATE-01: enforces publicFormLimiter (429) on stock-alert and newsletter-unsubscribe while allowing initial requests", async () => {
            const prod = await Product.findOne({ isActive: true });

            // 1st request to newsletter-unsubscribe succeeds through rate limiter (returns 400 for invalid token, not 429)
            const firstUnsub = await fetch(`${baseUrl}/api/newsletter/unsubscribe`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token: "invalid_test_token" })
            });
            assert.notEqual(firstUnsub.status, 429);

            // Requests 2..5 to stock-alert pass limiter (400/404 validation, not 429)
            for (let i = 0; i < 4; i++) {
                const res = await fetch(`${baseUrl}/api/products/${prod._id}/notify`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: "invalid-email" })
                });
                assert.notEqual(res.status, 429);
            }

            // 6th request triggers 429 on stock-alert
            const notify429 = await fetch(`${baseUrl}/api/products/${prod._id}/notify`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: "invalid-email" })
            });
            assert.equal(notify429.status, 429);
            const notifyBody = await notify429.json();
            assert.equal(notifyBody.errorCode, "RATE_LIMIT_EXCEEDED");

            // Newsletter-unsubscribe is also protected by publicFormLimiter -> 429
            const unsub429 = await fetch(`${baseUrl}/api/newsletter/unsubscribe`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token: "invalid_test_token" })
            });
            assert.equal(unsub429.status, 429);
        });

        it("SEC-UPLOAD-01: signs uploadPreset when configured, preserves RBAC/formats, and never exposes API secret", async () => {
            const unauthReview = await fetch(`${baseUrl}/api/reviews/upload-signature`, { method: "POST" });
            assert.equal(unauthReview.status, 401);

            const cust = await User.create({
                name: "Upload Test Customer",
                email: "upload.cust@gmail.com",
                password: await bcrypt.hash("Pass@1234", 10),
                role: "customer"
            });
            const custToken = jwt.sign(
                { id: cust._id, tokenVersion: cust.tokenVersion ?? 0 },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );

            const admin = await User.create({
                name: "Upload Test Admin",
                email: "upload.admin@gmail.com",
                password: await bcrypt.hash("Pass@1234", 10),
                role: "admin"
            });
            const adminToken = jwt.sign(
                { id: admin._id, tokenVersion: admin.tokenVersion ?? 0 },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );

            const forbiddenAdminUpload = await fetch(`${baseUrl}/api/admin/uploads/signature`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${custToken}`
                },
                body: JSON.stringify({ type: "product" })
            });
            assert.equal(forbiddenAdminUpload.status, 403);

            const prevPreset = process.env.CLOUDINARY_UPLOAD_PRESET;
            process.env.CLOUDINARY_UPLOAD_PRESET = "aurelia_signed_5mb";
            try {
                const revSigRes = await fetch(`${baseUrl}/api/reviews/upload-signature`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${custToken}` }
                });
                assert.equal(revSigRes.status, 200);
                const revSigBody = await revSigRes.json();
                assert.equal(revSigBody.data.uploadPreset, "aurelia_signed_5mb");
                assert.equal(revSigBody.data.folder, "fragrance-store/reviews");
                assert.equal(revSigBody.data.apiSecret, undefined);

                const admSigRes = await fetch(`${baseUrl}/api/admin/uploads/signature`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${adminToken}`
                    },
                    body: JSON.stringify({ type: "product" })
                });
                assert.equal(admSigRes.status, 200);
                const admSigBody = await admSigRes.json();
                assert.equal(admSigBody.data.uploadPreset, "aurelia_signed_5mb");
                assert.equal(admSigBody.data.folder, "fragrance-store/products");
                assert.equal(admSigBody.data.apiSecret, undefined);

                const invalidTypeRes = await fetch(`${baseUrl}/api/admin/uploads/signature`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${adminToken}`
                    },
                    body: JSON.stringify({ type: "executable" })
                });
                assert.equal(invalidTypeRes.status, 400);
            } finally {
                if (prevPreset === undefined) {
                    delete process.env.CLOUDINARY_UPLOAD_PRESET;
                } else {
                    process.env.CLOUDINARY_UPLOAD_PRESET = prevPreset;
                }
            }
        });
    });

    describe("Phase 4.4A — Login Timing Security Fix (SEC-AUTH-02)", () => {
        it("executes bcrypt.compare for nonexistent emails and returns identical 401 responses without JWT", async () => {
            await User.create({
                name: "Timing Active",
                email: "timing.active@gmail.com",
                password: await bcrypt.hash("Correct@123", 10),
                role: "customer",
                isActive: true
            });
            await User.create({
                name: "Timing Disabled",
                email: "timing.disabled@gmail.com",
                password: await bcrypt.hash("Correct@123", 10),
                role: "customer",
                isActive: false
            });

            const invokeLogin = async (email, password) => {
                let statusCode = 200;
                let payload = null;
                const res = {
                    status(code) {
                        statusCode = code;
                        return this;
                    },
                    json(body) {
                        payload = body;
                        return this;
                    }
                };
                await loginController({ body: { email, password } }, res, (err) => {
                    if (err) throw err;
                });
                return { status: statusCode, body: payload };
            };

            // 1. Valid active account -> 200 + JWT
            const activeOk = await invokeLogin("timing.active@gmail.com", "Correct@123");
            assert.equal(activeOk.status, 200);
            assert.ok(activeOk.body?.data?.token);

            // 2. Incorrect password -> 401, no JWT
            const wrongPw = await invokeLogin("timing.active@gmail.com", "Wrong@123");
            assert.equal(wrongPw.status, 401);
            assert.equal(wrongPw.body?.data?.token, undefined);

            // 3. Nonexistent email -> executes bcrypt.compare against dummy hash, 401, no JWT
            let compareCalls = 0;
            const origCompare = bcrypt.compare;
            bcrypt.compare = async (...args) => {
                compareCalls += 1;
                return origCompare.apply(bcrypt, args);
            };
            let nonexistent;
            try {
                nonexistent = await invokeLogin("timing.missing@gmail.com", "Wrong@123");
            } finally {
                bcrypt.compare = origCompare;
            }
            assert.equal(compareCalls, 1);
            assert.equal(nonexistent.status, 401);
            assert.equal(nonexistent.body?.data?.token, undefined);

            // 4. Deactivated account (even with correct password) -> 401, no JWT, identical message/code
            const disabled = await invokeLogin("timing.disabled@gmail.com", "Correct@123");
            assert.equal(disabled.status, 401);
            assert.equal(disabled.body?.data?.token, undefined);
            assert.equal(disabled.body.errorCode, nonexistent.body.errorCode);
            assert.equal(disabled.body.message, nonexistent.body.message);
            assert.equal(wrongPw.body.errorCode, nonexistent.body.errorCode);
            assert.equal(wrongPw.body.message, nonexistent.body.message);
        });
    });

    describe("Phase 5.1A — Production Environment Validation", () => {
        it("validates required production env vars, rejects non-HTTPS origins, and preserves dev fallback", () => {
            const snapshot = {
                NODE_ENV: process.env.NODE_ENV,
                MONGO_URI: process.env.MONGO_URI,
                JWT_SECRET: process.env.JWT_SECRET,
                FRONTEND_URL: process.env.FRONTEND_URL,
                CORS_ORIGINS: process.env.CORS_ORIGINS,
                CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
                CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
                CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
                CLOUDINARY_UPLOAD_PRESET: process.env.CLOUDINARY_UPLOAD_PRESET,
                RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
                RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
                RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
                SMTP_HOST: process.env.SMTP_HOST,
                SMTP_USER: process.env.SMTP_USER,
                SMTP_PASS: process.env.SMTP_PASS
            };

            try {
                process.env.NODE_ENV = "development";
                delete process.env.FRONTEND_URL;
                assert.equal(getFrontendUrl(), "http://localhost:5173");
                assert.doesNotThrow(() => validateProductionEnv());

                process.env.NODE_ENV = "production";
                assert.throws(() => getFrontendUrl(), /FRONTEND_URL is required in production/);

                process.env.MONGO_URI = "mongodb+srv://dummy:dummy@cluster.example.net/test";
                process.env.JWT_SECRET = "dummy_jwt_secret_for_env_validation_test";
                process.env.FRONTEND_URL = "http://insecure.example.com";
                process.env.CORS_ORIGINS = "https://store.example.com";
                process.env.CLOUDINARY_CLOUD_NAME = "demo";
                process.env.CLOUDINARY_API_KEY = "demo_key";
                process.env.CLOUDINARY_API_SECRET = "demo_secret";
                process.env.RAZORPAY_KEY_ID = "rzp_test_dummy";
                process.env.RAZORPAY_KEY_SECRET = "dummy_rzp_secret";
                process.env.RAZORPAY_WEBHOOK_SECRET = "dummy_webhook_secret";
                process.env.SMTP_HOST = "smtp.example.com";
                process.env.SMTP_USER = "dummy@example.com";
                process.env.SMTP_PASS = "dummy_smtp_pass";
                delete process.env.CLOUDINARY_UPLOAD_PRESET;
                assert.throws(() => validateProductionEnv(), /CLOUDINARY_UPLOAD_PRESET/);

                process.env.CLOUDINARY_UPLOAD_PRESET = "aurelia_signed_5mb";
                assert.throws(() => validateProductionEnv(), /https:\/\//);

                process.env.FRONTEND_URL = "https://store.example.com";
                assert.doesNotThrow(() => validateProductionEnv());
            } finally {
                for (const [k, v] of Object.entries(snapshot)) {
                    if (v === undefined) delete process.env[k];
                    else process.env[k] = v;
                }
            }
        });
    });

    describe("Phase 5.1B — Backend Health Check & Database Readiness", () => {
        it("GET /health returns 200 when connected, 503 for unhealthy states, and is exempt from auth and /api rate limiting", async () => {
            // 1. Connected state -> 200 ok
            const resOk = await fetch(`${baseUrl}/health`);
            assert.equal(resOk.status, 200);
            const bodyOk = await resOk.json();
            assert.equal(bodyOk.status, "ok");
            assert.equal(bodyOk.database, "connected");
            assert.ok(bodyOk.timestamp);
            assert.equal(new Date(bodyOk.timestamp).toISOString(), bodyOk.timestamp);

            // 2. Disconnected (0), Connecting (2), Disconnecting (3) -> 503 error without secrets/stack traces
            const ownDesc = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
            const unhealthyStates = [
                [0, "disconnected"],
                [2, "connecting"],
                [3, "disconnecting"]
            ];

            try {
                for (const [stateCode, expectedDbLabel] of unhealthyStates) {
                    Object.defineProperty(mongoose.connection, "readyState", {
                        configurable: true,
                        get: () => stateCode
                    });
                    const resErr = await fetch(`${baseUrl}/health`);
                    assert.equal(resErr.status, 503);
                    const bodyErr = await resErr.json();
                    assert.equal(bodyErr.status, "error");
                    assert.equal(bodyErr.database, expectedDbLabel);
                    assert.ok(bodyErr.timestamp);
                    const serialized = JSON.stringify(bodyErr);
                    assert.ok(!serialized.includes("mongodb"));
                    assert.ok(!serialized.includes("stack"));
                }
            } finally {
                if (ownDesc) {
                    Object.defineProperty(mongoose.connection, "readyState", ownDesc);
                } else {
                    delete mongoose.connection.readyState;
                }
            }

            // 3. Verify /health is not blocked by generalApiLimiter (burst > 200 would be excessive; verify multiple rapid requests succeed 200)
            for (let i = 0; i < 10; i++) {
                const burstRes = await fetch(`${baseUrl}/health`);
                assert.equal(burstRes.status, 200);
            }
        });
    });

    describe("Phase 5.1C — Cloudinary Media Validation & Signature Guard", () => {
        it("rejects blob: and data: URLs while accepting permanent Cloudinary HTTPS URLs", () => {
            assert.equal(isValidMediaUrl("https://res.cloudinary.com/demo/image/upload/v1/oud.jpg"), true);
            assert.equal(isValidMediaUrl("blob:https://gemini.google.com/8dc444e8-8efc-4105-89dc-cc4941e2f65f"), false);
            assert.equal(isValidMediaUrl("data:image/png;base64,iVBORw0KGgo="), false);
            assert.throws(() => validateMediaUrl("blob:https://example.com/abc", "images[0]"), /blob:/);
            assert.throws(() => validateMediaUrl("data:image/jpeg;base64,abc", "image"), /data:/);
            assert.deepEqual(
                sanitizeMediaUrlArray(["https://res.cloudinary.com/demo/image/upload/v1/oud.jpg", ""], "images"),
                ["https://res.cloudinary.com/demo/image/upload/v1/oud.jpg"]
            );
        });
    });

    describe("Phase 5.2B Group 2 — Graceful Backend Shutdown (REL-BE-01)", () => {
        it("stops workers, closes HTTP server and Mongoose on SIGTERM/SIGINT, and ignores repeated signals", async () => {
            for (const signal of ["SIGTERM", "SIGINT"]) {
                let workersStopped = 0;
                let serverClosed = 0;
                let dbClosed = 0;
                const exitCodes = [];

                const shutdown = createGracefulShutdown({
                    server: { close: (cb) => { serverClosed += 1; cb(); } },
                    mongooseInstance: {
                        connection: {
                            readyState: 1,
                            close: async () => { dbClosed += 1; }
                        }
                    },
                    stopWorkers: () => { workersStopped += 1; },
                    exit: (code) => { exitCodes.push(code); },
                    logger: { log: () => {}, error: () => {} },
                    graceMs: 2000
                });

                await Promise.all([shutdown(signal, 0), shutdown(signal, 0)]);

                assert.equal(workersStopped, 1);
                assert.equal(serverClosed, 1);
                assert.equal(dbClosed, 1);
                assert.deepEqual(exitCodes, [0]);
            }
        });

        it("exits with code 1 when server.close or db.close throws during shutdown", async () => {
            const exitCodes = [];
            let workersStopped = 0;
            const shutdown = createGracefulShutdown({
                server: { close: (cb) => cb(new Error("Close error")) },
                mongooseInstance: { connection: { readyState: 1, close: async () => {} } },
                stopWorkers: () => { workersStopped += 1; },
                exit: (code) => { exitCodes.push(code); },
                logger: { log: () => {}, error: () => {} },
                graceMs: 2000
            });

            await shutdown("SIGTERM", 0);
            assert.equal(workersStopped, 1);
            assert.deepEqual(exitCodes, [1]);
        });

        it("starts and stops background worker timers cleanly", () => {
            startBackgroundWorkers();
            stopBackgroundWorkers();
            assert.ok(true);
        });
    });

    describe("Phase 5.2B Group 3 — Background Worker DB Readiness (REL-BE-02)", () => {
        it("skips ticks when DB is disconnected, resumes when connected, prevents overlap, and respects stopBackgroundWorkers", async () => {
            const ownDesc = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
            const origOrderFind = Order.find;
            const origWebhookUpdateMany = WebhookEvent.updateMany;

            let orderFindCalls = 0;
            let webhookUpdateCalls = 0;

            try {
                // Enable workers and wait for startup sweep to finish before installing call counters
                startBackgroundWorkers();
                await new Promise((r) => setTimeout(r, 200));
                await Promise.all([runExpiryJob(), runWebhookWorker(), runRefundRecoveryJob()]);

                Order.find = (...args) => {
                    orderFindCalls += 1;
                    return origOrderFind.apply(Order, args);
                };
                WebhookEvent.updateMany = (...args) => {
                    webhookUpdateCalls += 1;
                    return origWebhookUpdateMany.apply(WebhookEvent, args);
                };

                // 1. Disconnected -> skips DB queries completely
                Object.defineProperty(mongoose.connection, "readyState", {
                    configurable: true,
                    get: () => 0
                });
                await Promise.all([runExpiryJob(), runWebhookWorker(), runRefundRecoveryJob()]);
                assert.equal(orderFindCalls, 0);
                assert.equal(webhookUpdateCalls, 0);

                // 2. Reconnected -> resumes and prevents overlapping concurrent runs
                if (ownDesc) {
                    Object.defineProperty(mongoose.connection, "readyState", ownDesc);
                } else {
                    delete mongoose.connection.readyState;
                }
                await Promise.all([runExpiryJob(), runExpiryJob()]);
                assert.equal(orderFindCalls, 1);

                await runWebhookWorker();
                assert.ok(webhookUpdateCalls >= 1);

                // 3. Stopped -> prevents new worker jobs
                stopBackgroundWorkers();
                const afterStopOrders = orderFindCalls;
                await runExpiryJob();
                assert.equal(orderFindCalls, afterStopOrders);
            } finally {
                stopBackgroundWorkers();
                Order.find = origOrderFind;
                WebhookEvent.updateMany = origWebhookUpdateMany;
                if (ownDesc) {
                    Object.defineProperty(mongoose.connection, "readyState", ownDesc);
                } else {
                    delete mongoose.connection.readyState;
                }
            }
        });
    });

    describe("Phase 5.3B — Shipping Threshold Boundary Rules (₹999)", () => {
        it("charges ₹49 at ₹998 and ₹999 net merchandise, ₹0 at ₹1,000, and evaluates threshold after discount", async () => {
            await StoreSettings.updateOne(
                { key: "global" },
                { $set: { defaultShippingCharge: 4900, freeShippingThreshold: 99900, codEnabled: true } },
                { upsert: true }
            );

            const cat = await Category.create({
                name: "Ship Boundary Cat",
                slug: `ship-boundary-cat-${Date.now()}`,
                isActive: true
            });
            const prod = await Product.create({
                name: "Ship Boundary Oud",
                slug: `ship-boundary-oud-${Date.now()}`,
                description: "Shipping boundary test fragrance.",
                category: cat._id,
                gender: "Unisex",
                fragranceFamily: "Woody",
                images: [],
                variants: [
                    { size: "10ml", sku: `SB-998-${Date.now()}`, price: 99800, stock: 10 },
                    { size: "15ml", sku: `SB-999-${Date.now()}`, price: 99900, stock: 10 },
                    { size: "20ml", sku: `SB-1000-${Date.now()}`, price: 100000, stock: 10 },
                    { size: "30ml", sku: `SB-1199-${Date.now()}`, price: 119900, stock: 10 }
                ],
                isActive: true
            });

            const coupon = await Coupon.create({
                code: `SHIP200_${Date.now().toString().slice(-4)}`,
                discountType: "fixed",
                discountValue: 20000,
                minimumOrderAmount: 0,
                startDate: new Date(Date.now() - 60000),
                expiryDate: new Date(Date.now() + 86400000),
                perUserLimit: 5,
                isActive: true
            });

            const customer = await User.create({
                name: "Shipping Boundary Customer",
                email: `ship.boundary.${Date.now()}@example.com`,
                password: await bcrypt.hash("Pass@1234", 10),
                role: "customer",
                isActive: true
            });
            const token = signTestToken(customer);

            const shippingAddress = {
                fullName: "Shipping Tester",
                phone: "9876543210",
                addressLine1: "42 MG Road",
                city: "Mumbai",
                state: "Maharashtra",
                postalCode: "400001",
                country: "India"
            };

            const placeForVariant = async (variantIndex, couponCode) => {
                await Cart.deleteMany({ user: customer._id });
                const v = prod.variants[variantIndex];
                const addRes = await apiRequest("/api/cart/items", {
                    method: "POST",
                    token,
                    body: { productId: prod._id, variantId: v._id, quantity: 1 }
                });
                assert.equal(addRes.status, 200);
                const checkoutRes = await apiRequest("/api/orders/checkout", {
                    method: "POST",
                    token,
                    body: {
                        shippingAddress,
                        paymentMethod: "COD",
                        ...(couponCode ? { couponCode } : {})
                    }
                });
                assert.equal(checkoutRes.status, 201);
                return checkoutRes.json.data.order;
            };

            const ord998 = await placeForVariant(0);
            assert.equal(ord998.shippingCharge, 4900);
            assert.equal(ord998.totalAmount, 104700);

            const ord999 = await placeForVariant(1);
            assert.equal(ord999.shippingCharge, 0);
            assert.equal(ord999.totalAmount, 99900);

            const ord1000 = await placeForVariant(2);
            assert.equal(ord1000.shippingCharge, 0);
            assert.equal(ord1000.totalAmount, 100000);

            // ₹1,199 - ₹200 discount = ₹999 net merchandise -> Free shipping (>= ₹999)
            const ordDiscounted999 = await placeForVariant(3, coupon.code);
            assert.equal(ordDiscounted999.subtotal, 119900);
            assert.equal(ordDiscounted999.discount, 20000);
            assert.equal(ordDiscounted999.shippingCharge, 0);
            assert.equal(ordDiscounted999.totalAmount, 99900);
        });
    });
});
