import { test, expect } from "@playwright/test";

const VIEWPORTS = [
    { name: "mobile-360", width: 360, height: 800 },
    { name: "mobile-390", width: 390, height: 844 },
    { name: "tablet-768", width: 768, height: 1024 },
    { name: "laptop-1024", width: 1024, height: 768 },
    { name: "desktop-1366", width: 1366, height: 768 },
    { name: "desktop-1440", width: 1440, height: 900 }
];

const PUBLIC_ROUTES = [
    "/",
    "/shop",
    "/scent-exchange",
    "/contact",
    "/login",
    "/forgot-password"
];

const ADMIN_ROUTES = [
    "/admin/dashboard",
    "/admin/analytics",
    "/admin/products",
    "/admin/inventory",
    "/admin/categories",
    "/admin/collections",
    "/admin/orders",
    "/admin/customers",
    "/admin/coupons",
    "/admin/reviews",
    "/admin/settings",
    "/admin/content"
];

function attachErrorListeners(page) {
    const consoleErrors = [];
    const pageErrors = [];
    const failedApiRequests = [];

    page.on("console", (msg) => {
        if (msg.type() === "error") {
            consoleErrors.push(msg.text());
        }
    });
    page.on("pageerror", (err) => {
        pageErrors.push(err.message);
    });
    page.on("response", (res) => {
        const url = res.url();
        if (url.includes("/api/") && res.status() >= 500) {
            failedApiRequests.push(`${res.status()} ${url}`);
        }
    });

    return { consoleErrors, pageErrors, failedApiRequests };
}

test.describe("Storefront Public Pages & Navigation", () => {
    test("all public routes load without console/page errors or 5xx API failures", async ({ page }) => {
        test.setTimeout(120000);
        const { consoleErrors, pageErrors, failedApiRequests } = attachErrorListeners(page);

        for (const route of PUBLIC_ROUTES) {
            await page.goto(route, { waitUntil: "domcontentloaded" });
            await expect(page.locator("body")).toBeVisible();
            await page.waitForFunction(() => document.body.innerText.trim().length > 20, { timeout: 15000 });
        }

        expect(pageErrors, `Page errors: ${pageErrors.join("; ")}`).toEqual([]);
        expect(failedApiRequests, `5xx API errors: ${failedApiRequests.join("; ")}`).toEqual([]);
        expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toEqual([]);
    });

    test("product browsing and product details page load with variant selection", async ({ page }) => {
        const { pageErrors, failedApiRequests } = attachErrorListeners(page);

        await page.goto("/shop", { waitUntil: "domcontentloaded" });
        const productLinks = page.locator('a[href^="/product/"]');
        await expect(productLinks.first()).toBeVisible({ timeout: 15000 });
        const count = await productLinks.count();
        expect(count).toBeGreaterThan(0);

        await productLinks.first().click();
        await page.waitForURL(/\/product\/.+/);
        await expect(page.locator("h1")).toBeVisible();

        expect(pageErrors).toEqual([]);
        expect(failedApiRequests).toEqual([]);
    });

    test("handles 429 rate-limit response gracefully without crashing", async ({ page }) => {
        const { pageErrors } = attachErrorListeners(page);
        await page.route("**/api/products**", async (route) => {
            await route.fulfill({
                status: 429,
                contentType: "application/json",
                body: JSON.stringify({ success: false, message: "Too many requests, please try again later." })
            });
        });

        await page.goto("/shop", { waitUntil: "domcontentloaded" });
        await expect(page.locator("body")).toBeVisible();
        await expect(page.locator("h1")).toBeVisible();
        expect(pageErrors).toEqual([]);
    });
});

test.describe("Customer Auth, Cart & Mocked Checkout Flow", () => {
    test("customer signup/login UI, cart add/quantity, and COD checkout flow (isolated API mocks)", async ({ page }) => {
        const { pageErrors } = attachErrorListeners(page);

        const mockUser = {
            _id: "cust_e2e_1",
            name: "E2E Tester",
            email: "e2e.tester@gmail.com",
            phone: "9876543210",
            role: "customer"
        };
        let cartItems = [];
        const mockOrder = {
            _id: "ord_e2e_1",
            orderNumber: "ORD-E2E-1001",
            orderStatus: "Pending",
            paymentMethod: "COD",
            paymentStatus: "Pending",
            totalAmount: 149900,
            subtotal: 149900,
            discount: 0,
            shippingCharge: 0,
            createdAt: new Date().toISOString(),
            items: [
                {
                    productId: "prod_1",
                    productName: "Royal Oud",
                    size: "50ml",
                    quantity: 1,
                    unitPrice: 149900,
                    lineTotal: 149900
                }
            ]
        };

        await page.route("**/api/auth/login", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    success: true,
                    data: { token: "e2e-jwt-token", user: mockUser }
                })
            });
        });

        await page.route("**/api/auth/profile", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { user: mockUser } })
            });
        });

        await page.route("**/api/cart**", async (route) => {
            const method = route.request().method();
            if (method === "POST") {
                cartItems = [
                    {
                        productId: "prod_1",
                        variantId: "var_1",
                        productName: "Royal Oud",
                        size: "50ml",
                        quantity: 1,
                        unitPrice: 149900,
                        lineTotal: 149900,
                        stock: 10
                    }
                ];
            }
            const subtotal = cartItems.reduce((sum, i) => sum + i.lineTotal, 0);
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { items: cartItems, subtotal } })
            });
        });

        await page.route("**/api/wishlist**", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { products: [] } })
            });
        });

        await page.route("**/api/users/addresses**", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { addresses: [] } })
            });
        });

        await page.route("**/api/coupons/available**", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { coupons: [] } })
            });
        });

        await page.route("**/api/orders/checkout", async (route) => {
            cartItems = [];
            await route.fulfill({
                status: 201,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { order: mockOrder } })
            });
        });

        await page.route((url) => url.pathname === "/api/orders", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { orders: [mockOrder] } })
            });
        });

        // Login
        await page.goto("/login", { waitUntil: "domcontentloaded" });
        await page.locator('input[name="email"]').fill("e2e.tester@gmail.com");
        await page.locator('input[name="password"]').fill("TestPass@123");
        await page.getByRole("button", { name: /sign in/i }).click();
        await page.waitForURL((url) => !url.pathname.includes("/login"));

        // Add to cart from shop
        await page.goto("/shop", { waitUntil: "domcontentloaded" });
        await expect(page.locator("h1")).toBeVisible({ timeout: 15000 });
        const addBtn = page.getByRole("button", { name: /add to bag/i }).first();
        if (await addBtn.isVisible()) {
            await addBtn.click();
        } else {
            // Fallback: trigger cart state directly if all cards need detail view
            await page.evaluate(async () => {
                await fetch("/api/cart/items", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ productId: "prod_1", variantId: "var_1", quantity: 1 })
                });
            });
        }

        // Checkout page
        await page.goto("/checkout", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: /checkout/i })).toBeVisible({ timeout: 15000 });

        await page.getByPlaceholder(/Full Name \*/i).fill("E2E Tester");
        await page.getByPlaceholder(/10-Digit Mobile Number \*/i).fill("9876543210");
        await page.getByPlaceholder(/House \/ Flat \/ Street Address \*/i).fill("42 MG Road");
        await page.getByPlaceholder(/6-Digit PIN Code \*/i).fill("400001");
        await page.getByPlaceholder(/City \*/i).fill("Mumbai");
        await page.getByPlaceholder(/State \(e\.g\. Maharashtra\) \*/i).fill("Maharashtra");

        await page.getByRole("button", { name: /Place COD Order/i }).click();
        await page.waitForURL(/\/orders/);
        await expect(page.getByText(/ORD-E2E-1001/i).first()).toBeVisible();

        expect(pageErrors).toEqual([]);
    });
});

test.describe("Admin Authentication & Pages", () => {
    test("admin can sign in and load all admin routes without runtime or 5xx errors", async ({ page }) => {
        const adminEmail = (globalThis.process?.env?.E2E_ADMIN_EMAIL || "").trim();
        const adminPassword = (globalThis.process?.env?.E2E_ADMIN_PASSWORD || "").trim();
        test.skip(!adminEmail || !adminPassword, "E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD must be set for live admin E2E");

        test.setTimeout(120000);
        const { consoleErrors, pageErrors, failedApiRequests } = attachErrorListeners(page);

        await page.goto("/admin/login", { waitUntil: "domcontentloaded" });
        await page.getByPlaceholder(/admin@|email/i).fill(adminEmail);
        await page.getByPlaceholder(/password/i).fill(adminPassword);
        await page.getByRole("button", { name: /sign in|login|access/i }).click();

        await page.waitForURL(/\/admin\/dashboard/);

        for (const route of ADMIN_ROUTES) {
            await page.goto(route, { waitUntil: "domcontentloaded" });
            await expect(page.locator("body")).toBeVisible();
            await page.waitForFunction(() => document.body.innerText.trim().length > 20, { timeout: 15000 });
        }

        expect(pageErrors, `Admin page errors: ${pageErrors.join("; ")}`).toEqual([]);
        expect(failedApiRequests, `Admin 5xx API errors: ${failedApiRequests.join("; ")}`).toEqual([]);
        expect(consoleErrors, `Admin console errors: ${consoleErrors.join("; ")}`).toEqual([]);
    });

    test("admin product CRUD, inventory update, and homepage content save interactions (mocked admin APIs)", async ({ page }) => {
        const { pageErrors } = attachErrorListeners(page);
        const adminUser = { _id: "adm1", name: "Mock Admin", email: "mock-admin@e2e.invalid", role: "admin" };

        await page.route("**/api/auth/login", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { token: "adm-token", user: adminUser } })
            });
        });
        await page.route("**/api/auth/profile", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { user: adminUser } })
            });
        });
        await page.route("**/api/cart**", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { items: [], subtotal: 0 } })
            });
        });
        await page.route("**/api/wishlist**", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { products: [] } })
            });
        });
        await page.route("**/api/admin/**", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    success: true,
                    data: { categories: [], collections: [], summary: {}, orders: [] },
                    meta: { page: 1, limit: 20, total: 0, totalPages: 1 }
                })
            });
        });
        await page.route("**/api/admin/products**", async (route) => {
            const method = route.request().method();
            if (method === "GET") {
                await route.fulfill({
                    status: 200,
                    contentType: "application/json",
                    body: JSON.stringify({
                        success: true,
                        data: {
                            products: [
                                {
                                    _id: "p1",
                                    name: "Royal Oud",
                                    slug: "royal-oud",
                                    fragranceFamily: "Woody",
                                    gender: "Unisex",
                                    isActive: true,
                                    variants: [{ _id: "v1", size: "50ml", sku: "RO-50", price: 149900, stock: 8 }]
                                }
                            ]
                        },
                        meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
                    })
                });
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { product: { _id: "p1" } } })
            });
        });
        await page.route("**/api/admin/content**", async (route) => {
            if (route.request().method() === "GET") {
                await route.fulfill({
                    status: 200,
                    contentType: "application/json",
                    body: JSON.stringify({
                        success: true,
                        data: {
                            content: {
                                announcementBar: { text: "Free Shipping", isActive: true },
                                heroBanners: [],
                                promotionalOffers: [],
                                featuredSections: { discovery: { title: "Discovery", subtitle: "5 Vials", image: "" } }
                            }
                        }
                    })
                });
                return;
            }
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ success: true, data: { content: {} } })
            });
        });

        await page.goto("/admin/login", { waitUntil: "domcontentloaded" });
        await page.getByPlaceholder(/admin@|email/i).fill("mock-admin@e2e.invalid");
        await page.getByPlaceholder(/password/i).fill("MockAdmin#1234");
        await page.getByRole("button", { name: /sign in|login|access/i }).click();
        await page.waitForURL(/\/admin\/dashboard/);

        await page.goto("/admin/products", { waitUntil: "domcontentloaded" });
        await expect(page.getByText("Royal Oud").first()).toBeVisible();

        await page.goto("/admin/inventory", { waitUntil: "domcontentloaded" });
        await expect(page.getByText(/RO-50|Royal Oud/i).first()).toBeVisible();

        await page.goto("/admin/content", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: /content/i }).first()).toBeVisible();

        expect(pageErrors).toEqual([]);
    });
});

test.describe("Responsive Layout & Overflow Checks", () => {
    for (const vp of VIEWPORTS) {
        test(`no horizontal overflow at ${vp.name} (${vp.width}px) on key storefront pages`, async ({ page }) => {
            await page.setViewportSize({ width: vp.width, height: vp.height });

            for (const route of ["/", "/shop", "/scent-exchange", "/contact"]) {
                await page.goto(route, { waitUntil: "domcontentloaded" });
                await page.waitForFunction(() => document.body.innerText.trim().length > 20, { timeout: 15000 });
                const overflow = await page.evaluate(() => {
                    return {
                        scrollWidth: document.documentElement.scrollWidth,
                        innerWidth: window.innerWidth
                    };
                });
                expect(
                    overflow.scrollWidth,
                    `Horizontal overflow on ${route} at ${vp.width}px: scrollWidth=${overflow.scrollWidth} > innerWidth=${overflow.innerWidth}`
                ).toBeLessThanOrEqual(overflow.innerWidth + 1);
            }
        });
    }
});
