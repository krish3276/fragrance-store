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

const { app } = require("../server");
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
});
