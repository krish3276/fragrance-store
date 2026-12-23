import { test, expect } from "@playwright/test";
import {
    cleanupE2eRecords,
    createE2eCoupon,
    createE2eCustomer,
    createE2eOrder,
    disconnectE2eDb,
    ensureE2eCatalogFixtures
} from "./helpers/e2eDb.js";

let fixtures;

test.beforeAll(async () => {
    fixtures = await ensureE2eCatalogFixtures();
});

test.afterAll(async () => {
    await disconnectE2eDb();
});

async function injectCustomerSession(page, token) {
    await page.addInitScript((jwtToken) => {
        window.localStorage.setItem("token", jwtToken);
    }, token);
}

test.describe("Group B1 — Customer Authentication", () => {
    const createdEmails = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ emails: createdEmails });
    });

    test("unauthenticated user is prompted/redirected on protected routes", async ({ page }) => {
        await page.goto("/checkout", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: /sign in to checkout/i })).toBeVisible();

        await page.goto("/orders", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("link", { name: /sign in/i }).first()).toBeVisible();

        await page.goto("/account", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("link", { name: /sign in/i }).first()).toBeVisible();
    });

    test("registration, duplicate email, logout, invalid login, valid login, and refresh persistence", async ({ page }) => {
        const uniqueEmail = `e2e.b1.${Date.now()}@gmail.com`;
        createdEmails.push(uniqueEmail);

        // 1. Register new customer via UI
        await page.goto("/login", { waitUntil: "domcontentloaded" });
        await page.getByRole("tab", { name: /create account/i }).click();
        await page.locator('input[name="name"]').fill("E2E Buyer");
        await page.locator('input[name="email"]').fill(uniqueEmail);
        await page.locator('input[name="password"]').fill("BuyerPass@123");

        const signupResPromise = page.waitForResponse(
            (res) => res.url().includes("/api/auth/signup") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /create account/i }).click();
        const signupRes = await signupResPromise;
        expect(signupRes.status()).toBe(201);

        await page.waitForURL((url) => !url.pathname.includes("/login"));

        // 2. Refresh preserves session
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.getByRole("button", { name: /e2e/i }).first()).toBeVisible();

        // 3. Logout via UI calls POST /api/auth/logout and clears session
        await page.getByRole("button", { name: /e2e/i }).first().click();
        const logoutResPromise = page.waitForResponse(
            (res) => res.url().includes("/api/auth/logout") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /sign out/i }).click();
        const logoutRes = await logoutResPromise;
        expect(logoutRes.status()).toBe(200);

        // 4. Duplicate registration shows 409 error
        await page.goto("/login", { waitUntil: "domcontentloaded" });
        await page.getByRole("tab", { name: /create account/i }).click();
        await page.locator('input[name="name"]').fill("E2E Buyer Dup");
        await page.locator('input[name="email"]').fill(uniqueEmail);
        await page.locator('input[name="password"]').fill("BuyerPass@123");
        await page.getByRole("button", { name: /create account/i }).click();
        await expect(page.getByRole("alert")).toContainText(/already registered/i);

        // 5. Invalid login shows 401 error
        await page.getByRole("tab", { name: /sign in/i }).click();
        await page.locator('input[name="email"]').fill(uniqueEmail);
        await page.locator('input[name="password"]').fill("WrongPass@999");
        await page.getByRole("button", { name: /sign in/i }).click();
        await expect(page.getByRole("alert")).toContainText(/invalid email or password/i);

        // 6. Valid login succeeds
        await page.locator('input[name="password"]').fill("BuyerPass@123");
        const loginResPromise = page.waitForResponse(
            (res) => res.url().includes("/api/auth/login") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /sign in/i }).click();
        const loginRes = await loginResPromise;
        expect(loginRes.status()).toBe(200);
        await page.waitForURL((url) => !url.pathname.includes("/login"));
    });
});

test.describe("Group B2 — Product Discovery", () => {
    test("search, filter, sort on /shop and variant selection on /product/:slug", async ({ page }) => {
        await page.goto("/shop", { waitUntil: "domcontentloaded" });
        await expect(page.getByText("E2E Royal Oud").first()).toBeVisible();
        await expect(page.getByText("E2E Velvet Mist").first()).toBeVisible();

        // Search
        const searchBox = page.getByRole("textbox", { name: "Search fragrances" });
        await searchBox.fill("Velvet Mist");
        await searchBox.press("Enter");
        await expect(page).toHaveURL(/search=Velvet\+Mist|search=Velvet%20Mist/);
        await expect(page.getByText("E2E Velvet Mist").first()).toBeVisible();

        // Clear search and sort
        await page.getByLabel("Clear search").click();
        await page.getByLabel("Sort fragrances").selectOption("price_desc");
        await expect(page).toHaveURL(/sort=price_desc/);

        // Navigate to product detail & switch variant
        await page.goto("/product/e2e-royal-oud", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "E2E Royal Oud" })).toBeVisible();
        await expect(page.getByText(/E2E-RO-50/i)).toBeVisible();

        await page.getByRole("button", { name: /100ml/i }).click();
        await expect(page.getByText(/E2E-RO-100/i)).toBeVisible();
        await expect(page.getByText(/2,499/).first()).toBeVisible();
    });
});

test.describe("Group B3 — Cart and Wishlist", () => {
    const userIds = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ userIds });
    });

    test("add to bag, quantity +/-, persistence after reload, remove item, and wishlist flow", async ({ page }) => {
        const { user, token } = await createE2eCustomer({
            name: "B3 Cart User",
            email: `e2e.b3.${Date.now()}@gmail.com`
        });
        userIds.push(user._id);
        await injectCustomerSession(page, token);

        await page.goto("/product/e2e-royal-oud", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "E2E Royal Oud" })).toBeVisible();

        // Add to bag
        const addResPromise = page.waitForResponse(
            (res) => res.url().includes("/api/cart/items") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /add to bag/i }).click();
        expect((await addResPromise).status()).toBe(200);

        const drawer = page.getByRole("complementary", { name: /your fragrance bag/i });
        await expect(drawer).toBeVisible();
        await expect(drawer.getByText("E2E Royal Oud")).toBeVisible();

        // Increase quantity -> 2
        const incPromise = page.waitForResponse(
            (res) => res.url().includes("/api/cart/items/") && res.request().method() === "PATCH"
        );
        await drawer.getByLabel(/increase quantity/i).first().click();
        expect((await incPromise).status()).toBe(200);
        await expect(drawer.getByText(/2,998/).first()).toBeVisible();

        // Reload persists cart
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.getByLabel("Open shopping bag").click();
        await expect(drawer.getByText(/2,998/).first()).toBeVisible();

        // Decrease quantity -> 1
        const decPromise = page.waitForResponse(
            (res) => res.url().includes("/api/cart/items/") && res.request().method() === "PATCH"
        );
        await drawer.getByLabel(/decrease quantity/i).first().click();
        expect((await decPromise).status()).toBe(200);
        await expect(drawer.getByText(/1,499/).first()).toBeVisible();

        // Remove item
        const delPromise = page.waitForResponse(
            (res) => res.url().includes("/api/cart/items/") && res.request().method() === "DELETE"
        );
        await drawer.getByLabel(/remove/i).first().click();
        expect((await delPromise).status()).toBe(200);
        await expect(drawer.getByText(/your bag is empty/i)).toBeVisible();

        await drawer.getByLabel("Close bag").click();

        // Wishlist add, persist across reload, and remove
        const wishAddPromise = page.waitForResponse(
            (res) => res.url().includes("/api/wishlist/") && res.request().method() === "POST"
        );
        await page.getByLabel(/save to wishlist|remove from wishlist/i).first().click();
        expect((await wishAddPromise).status()).toBe(200);

        await page.goto("/wishlist", { waitUntil: "domcontentloaded" });
        await expect(page.getByText("E2E Royal Oud").first()).toBeVisible();
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.getByText("E2E Royal Oud").first()).toBeVisible();

        const wishDelPromise = page.waitForResponse(
            (res) => res.url().includes("/api/wishlist/") && res.request().method() === "DELETE"
        );
        await page.getByLabel(/remove/i).first().click();
        expect((await wishDelPromise).status()).toBe(200);
        await expect(page.getByText(/your wishlist is empty/i)).toBeVisible();
    });
});

test.describe("Group B4 & B5 — Coupons, Checkout Validation & Shipping Thresholds", () => {
    const userIds = [];
    const couponIds = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ userIds, couponIds });
    });

    test("validates phone/PIN, enforces ₹49 vs Free shipping, and applies/rejects/removes coupons", async ({ page }) => {
        const { user, token } = await createE2eCustomer({
            name: "B45 Checkout User",
            email: `e2e.b45.${Date.now()}@gmail.com`
        });
        userIds.push(user._id);

        const validCode = `E2E10_${Date.now().toString().slice(-4)}`;
        const expiredCode = `E2EOLD_${Date.now().toString().slice(-4)}`;
        const validCoupon = await createE2eCoupon({
            code: validCode,
            discountType: "percentage",
            discountValue: 10,
            maxDiscount: 50000
        });
        const expiredCoupon = await createE2eCoupon({
            code: expiredCode,
            discountType: "fixed",
            discountValue: 10000,
            startDate: new Date(Date.now() - 48 * 60 * 60 * 1000),
            expiryDate: new Date(Date.now() - 24 * 60 * 60 * 1000)
        });
        couponIds.push(validCoupon._id, expiredCoupon._id);

        await injectCustomerSession(page, token);

        // 1. Add below-threshold item (₹599 < ₹999 -> ₹49 shipping)
        await page.goto("/product/e2e-velvet-mist", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: /add to bag/i }).click();
        await expect(page.getByRole("complementary", { name: /your fragrance bag/i })).toBeVisible();

        await page.goto("/checkout", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: /checkout/i })).toBeVisible();
        await expect(page.getByText("₹49").first()).toBeVisible();
        await expect(page.getByText("₹648").first()).toBeVisible();

        // 2. Invalid phone & PIN validation
        await page.getByLabel(/Full Name/i).fill("Aarav Sharma");
        await page.getByLabel(/10-Digit Mobile Number/i).fill("12345");
        await page.getByLabel(/House \/ Flat \/ Street Address/i).fill("42 MG Road");
        await page.getByLabel(/^City/i).fill("Mumbai");
        await page.getByLabel(/^State/i).fill("Maharashtra");
        await page.getByLabel(/6-Digit PIN Code/i).fill("123");
        await page.getByRole("button", { name: /Place COD Order/i }).click();
        await expect(page.getByText(/valid 10-digit Indian mobile number/i).first()).toBeVisible();

        // 3. Coupons: invalid, expired, valid apply, remove
        const couponInput = page.getByPlaceholder(/coupon code/i);
        await couponInput.fill("NOPE999");
        await page.getByRole("button", { name: /^Apply$/i }).click();
        await expect(page.getByText(/invalid|not found|expired/i).first()).toBeVisible();

        await couponInput.fill(expiredCode);
        await page.getByRole("button", { name: /^Apply$/i }).click();
        await expect(page.getByText(/expired/i).first()).toBeVisible();

        await couponInput.fill(validCode);
        await page.getByRole("button", { name: /^Apply$/i }).click();
        await expect(page.getByText(new RegExp(validCode))).toBeVisible();
        await expect(page.getByText(/-₹59\.9|-₹60/).first()).toBeVisible();

        await page.getByRole("button", { name: /^Remove$/i }).click();
        await expect(page.getByText(new RegExp(`Coupon ${validCode} applied`))).not.toBeVisible();

        // 4. Add ₹1,499 item -> above ₹999 threshold -> Free shipping
        await page.goto("/product/e2e-royal-oud", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: /add to bag/i }).click();
        await page.goto("/checkout", { waitUntil: "domcontentloaded" });
        await expect(page.getByText("Free").first()).toBeVisible();
    });
});

test.describe("Group B6 — Real End-to-End COD Order Placement", () => {
    const userIds = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ userIds });
    });

    test("places real COD order, clears cart, and verifies order in /orders & /orders/:orderNumber", async ({ page }) => {
        const { user, token } = await createE2eCustomer({
            name: "B6 COD User",
            email: `e2e.b6.${Date.now()}@gmail.com`
        });
        userIds.push(user._id);
        await injectCustomerSession(page, token);

        await page.goto("/product/e2e-royal-oud", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: /add to bag/i }).click();

        await page.goto("/checkout", { waitUntil: "domcontentloaded" });
        await page.getByLabel(/Full Name/i).fill("B6 COD Customer");
        await page.getByLabel(/10-Digit Mobile Number/i).fill("9876543210");
        await page.getByLabel(/House \/ Flat \/ Street Address/i).fill("101 Marine Drive");
        await page.getByLabel(/^City/i).fill("Mumbai");
        await page.getByLabel(/^State/i).fill("Maharashtra");
        await page.getByLabel(/6-Digit PIN Code/i).fill("400001");

        const checkoutPromise = page.waitForResponse(
            (res) => res.url().includes("/api/orders/checkout") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /Place COD Order/i }).click();
        const checkoutRes = await checkoutPromise;
        expect(checkoutRes.status()).toBe(201);
        const checkoutJson = await checkoutRes.json();
        const orderNumber = checkoutJson.data.order.orderNumber;
        expect(orderNumber).toMatch(/^ORD-/);

        await page.waitForURL(new RegExp(`/orders\\?placed=${orderNumber}`));
        await expect(page.getByText(new RegExp(orderNumber)).first()).toBeVisible();

        // Cart cleared
        await page.getByLabel("Open shopping bag").click();
        await expect(page.getByText(/your bag is empty/i)).toBeVisible();
        await page.getByLabel("Close bag").click();

        // Open order details & tracking
        await page.getByRole("link", { name: /view details/i }).first().click();
        await page.waitForURL(new RegExp(`/orders/${orderNumber}`));
        await expect(page.getByText("E2E Royal Oud").first()).toBeVisible();
        await expect(page.getByText("101 Marine Drive").first()).toBeVisible();
        await expect(page.getByText(/Cash on Delivery/i).first()).toBeVisible();
    });
});

test.describe("Group B7 — Razorpay Test-Mode Browser Flow (Mocked window.Razorpay)", () => {
    const userIds = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ userIds });
    });

    test("handles modal dismissal, callback verification success, and invalid signature failure without duplicate checkout", async ({ page }) => {
        const { user, token } = await createE2eCustomer({
            name: "B7 Razorpay User",
            email: `e2e.b7.${Date.now()}@gmail.com`
        });
        userIds.push(user._id);
        await injectCustomerSession(page, token);

        // Add item to real cart
        await page.goto("/product/e2e-royal-oud", { waitUntil: "domcontentloaded" });
        const b7AddRes = page.waitForResponse(
            (res) => res.url().includes("/api/cart/items") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /add to bag/i }).click();
        expect((await b7AddRes).status()).toBe(200);

        // Mock gateway create-order + verify + window.Razorpay (real /api/orders/checkout creates pending order)
        await page.route("**/api/payments/razorpay/create-order", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    success: true,
                    data: {
                        razorpayOrderId: "order_mock_rzp_1",
                        amount: 149900,
                        currency: "INR",
                        keyId: "rzp_test_mock"
                    }
                })
            });
        });

        let verifyMode = "fail";
        await page.route("**/api/payments/razorpay/verify", async (route) => {
            if (verifyMode === "fail") {
                await route.fulfill({
                    status: 400,
                    contentType: "application/json",
                    body: JSON.stringify({
                        success: false,
                        message: "Invalid payment signature",
                        errorCode: "INVALID_PAYMENT_SIGNATURE"
                    })
                });
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    success: true,
                    data: { order: { orderNumber: "ORD-MOCK-OK", paymentStatus: "Paid" } }
                })
            });
        });

        await page.route("https://checkout.razorpay.com/**", (route) => route.abort());

        await page.addInitScript(() => {
            window.__rzpMode = "dismiss";
            window.Razorpay = function MockRazorpay(opts) {
                return {
                    open() {
                        if (window.__rzpMode === "dismiss") {
                            opts.modal?.ondismiss?.();
                        } else {
                            opts.handler?.({
                                razorpay_order_id: opts.order_id,
                                razorpay_payment_id: "pay_mock_1",
                                razorpay_signature: "sig_mock_1"
                            });
                        }
                    }
                };
            };
        });

        let mockCheckoutCount = 0;
        const mockCheckoutHandler = async (route) => {
            mockCheckoutCount += 1;
            await route.fulfill({
                status: 201,
                contentType: "application/json",
                body: JSON.stringify({
                    success: true,
                    data: {
                        order: {
                            orderNumber: `ORD-MOCK-${mockCheckoutCount}`,
                            totalAmount: 149900,
                            paymentMethod: "Razorpay",
                            paymentStatus: "Pending"
                        }
                    }
                })
            });
        };
        await page.route("**/api/orders/checkout", mockCheckoutHandler);

        await page.goto("/checkout", { waitUntil: "domcontentloaded" });
        await page.getByLabel(/Full Name/i).fill("B7 Rzp Customer");
        await page.getByLabel(/10-Digit Mobile Number/i).fill("9876543210");
        await page.getByLabel(/House \/ Flat \/ Street Address/i).fill("12 Colaba Causeway");
        await page.getByLabel(/^City/i).fill("Mumbai");
        await page.getByLabel(/^State/i).fill("Maharashtra");
        await page.getByLabel(/6-Digit PIN Code/i).fill("400001");

        await page.getByRole("button", { name: /Razorpay/i }).click();

        // 1. Modal dismissal
        await page.getByRole("button", { name: /Pay .* with Razorpay/i }).click();
        await expect(page.getByText(/Payment window closed\./i)).toBeVisible({ timeout: 15000 });
        expect(mockCheckoutCount).toBe(1);

        // 2. Signature verification failure
        await page.evaluate(() => {
            window.__rzpMode = "callback";
        });
        await page.getByRole("button", { name: /Pay .* with Razorpay/i }).click();
        await expect(page.getByText(/Invalid payment signature/i)).toBeVisible({ timeout: 15000 });
        expect(mockCheckoutCount).toBe(2);

        // 3. Callback verification success (uses real /api/orders/checkout on isolated E2E backend)
        await page.unroute("**/api/orders/checkout", mockCheckoutHandler);
        verifyMode = "success";
        await page.getByRole("button", { name: /Pay .* with Razorpay/i }).click();
        await page.waitForURL(/\/orders\?placed=/, { timeout: 15000 });
    });
});

test.describe("Group B8 — Order Management & Self-Cancellation", () => {
    const userIds = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ userIds });
    });

    test("allows cancelling Confirmed order, rejects/hides cancel for Processing, and updates timeline", async ({ page }) => {
        const { user, token } = await createE2eCustomer({
            name: "B8 Orders User",
            email: `e2e.b8.${Date.now()}@gmail.com`
        });
        userIds.push(user._id);

        const suffix = Date.now().toString().slice(-5);
        const confirmedOrder = await createE2eOrder({
            userId: user._id,
            product: fixtures.royalOud,
            orderNumber: `ORD-B8C-${suffix}`,
            orderStatus: "Confirmed"
        });
        const processingOrder = await createE2eOrder({
            userId: user._id,
            product: fixtures.royalOud,
            orderNumber: `ORD-B8P-${suffix}`,
            orderStatus: "Processing"
        });

        await injectCustomerSession(page, token);
        const profilePromise = page.waitForResponse(
            (res) => res.url().includes("/api/auth/profile")
        );
        await page.goto("/orders", { waitUntil: "domcontentloaded" });
        const profileRes = await profilePromise;
        expect(profileRes.status()).toBe(200);

        await expect(page.getByText(confirmedOrder.orderNumber)).toBeVisible();
        await expect(page.getByText(processingOrder.orderNumber)).toBeVisible();

        // Only 1 Cancel Order button on /orders (for Confirmed, not Processing)
        await expect(page.getByRole("button", { name: /cancel order/i })).toHaveCount(1);

        // Open Confirmed order detail -> Cancel Order via modal
        await page.goto(`/orders/${confirmedOrder.orderNumber}`, { waitUntil: "domcontentloaded" });
        await expect(page.getByText(/TRACK YOUR ORDER/i)).toBeVisible();

        await page.getByRole("button", { name: /cancel order/i }).click();
        const cancelPromise = page.waitForResponse(
            (res) =>
                res.url().includes(`/api/orders/${confirmedOrder.orderNumber}/cancel`) &&
                res.request().method() === "PATCH"
        );
        await page.getByRole("button", { name: /confirm cancellation/i }).click();
        expect((await cancelPromise).status()).toBe(200);

        await expect(page.getByText(/has been cancelled/i)).toBeVisible();
        await expect(page.getByText(/CANCELLED/i).first()).toBeVisible();
    });
});
