require("dotenv").config();
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

// Ensure tests never send real SMTP emails and have a deterministic Razorpay test secret
process.env.NODE_ENV = "test";
delete process.env.SMTP_HOST;
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;
if (!process.env.RAZORPAY_KEY_ID) process.env.RAZORPAY_KEY_ID = "rzp_test_dummy";
if (!process.env.RAZORPAY_KEY_SECRET) process.env.RAZORPAY_KEY_SECRET = "rzp_secret_test_dummy";

const { app } = require("../server");
const User = require("../Models/user");
const Category = require("../Models/category");
const Product = require("../Models/product");
const Coupon = require("../Models/coupon");
const CouponUsage = require("../Models/couponUsage");
const Cart = require("../Models/cart");
const Order = require("../Models/order");
const StoreSettings = require("../Models/storeSettings");
const { verifyCheckoutSignature } = require("../utils/razorpayClient");

let server;
let baseUrl;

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
});
