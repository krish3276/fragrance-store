import { test, expect } from "@playwright/test";
import {
    cleanupE2eRecords,
    createE2eCustomer,
    createE2eOrder,
    disconnectE2eDb,
    ensureE2eCatalogFixtures,
    getE2eAdminSession,
    signExpiredJwt
} from "./helpers/e2eDb.js";

const E2E_API = "http://localhost:5055/api";

let fixtures;
let adminSession;

test.beforeAll(async () => {
    fixtures = await ensureE2eCatalogFixtures();
    adminSession = await getE2eAdminSession();
});

test.afterAll(async () => {
    await disconnectE2eDb();
});

async function injectSession(page, token) {
    await page.addInitScript((jwtToken) => {
        window.localStorage.setItem("token", jwtToken);
    }, token);
}

test.describe("Group C1 — Admin Authentication & Authorization", () => {
    const userIds = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ userIds });
        adminSession = await getE2eAdminSession();
    });

    test("redirects unauthenticated users, rejects invalid login, persists admin session on reload, and signs out", async ({ page }) => {
        // 1. Unauthenticated access to protected admin routes redirects to /admin/login
        await page.goto("/admin/products", { waitUntil: "domcontentloaded" });
        await page.waitForURL(/\/admin\/login/);

        await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
        await page.waitForURL(/\/admin\/login/);
        await expect(page.getByRole("heading", { name: /Administrator Sign In/i })).toBeVisible();

        // 2. Invalid admin credentials rejected
        await page.getByPlaceholder(/admin@|email/i).fill(adminSession.email);
        await page.getByPlaceholder(/password/i).fill("WrongPass#999");
        const badLoginRes = page.waitForResponse(
            (res) => res.url().includes("/api/auth/login") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /sign in|login|access/i }).click();
        expect((await badLoginRes).status()).toBe(401);
        await expect(page.getByText(/invalid|incorrect|failed/i).first()).toBeVisible({ timeout: 10000 });
        expect(page.url()).toContain("/admin/login");

        // 3. Valid admin login -> /admin/dashboard -> reload persistence
        await page.getByPlaceholder(/password/i).fill(adminSession.password);
        const loginRes = page.waitForResponse(
            (res) => res.url().includes("/api/auth/login") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /sign in|login|access/i }).click();
        expect((await loginRes).status()).toBe(200);
        await page.waitForURL(/\/admin\/dashboard/);

        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page).toHaveURL(/\/admin\/dashboard/);
        await expect(page.getByRole("heading", { name: /dashboard/i }).first()).toBeVisible();

        // 4. Logout clears session and redirects to /admin/login
        await page.getByRole("button", { name: /^Logout$/i }).click();
        await page.waitForURL(/\/admin\/login/);
        await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
        await page.waitForURL(/\/admin\/login/);
    });

    test("blocks customer account from admin UI routes and backend admin APIs (403)", async ({ page, request }) => {
        const { user, token } = await createE2eCustomer({
            name: "C1 Customer User",
            email: `e2e.c1.cust.${Date.now()}@gmail.com`
        });
        userIds.push(user._id);

        // Backend 403 verification
        const statsRes = await request.get(`${E2E_API}/admin/dashboard/stats`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        expect(statsRes.status()).toBe(403);

        const createProdRes = await request.post(`${E2E_API}/admin/products`, {
            headers: { Authorization: `Bearer ${token}` },
            data: { name: "Unauthorized Perfume" }
        });
        expect(createProdRes.status()).toBe(403);

        // Frontend AdminRoute blocks customer from /admin/dashboard
        await injectSession(page, token);
        await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: /Administrator Access Required/i })).toBeVisible({ timeout: 15000 });
    });
});

test.describe("Group C2 — Admin Product & Inventory Management (Real Backend)", () => {
    const productIds = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ productIds });
    });

    test("validates required fields, creates, searches, edits price, updates inventory, and deactivates product", async ({ page }) => {
        const freshAdmin = await getE2eAdminSession();
        await injectSession(page, freshAdmin.token);
        const suffix = Date.now().toString().slice(-5);
        const prodName = `E2E Amber Smoke ${suffix}`;
        const updatedName = `E2E Amber Smoke Reserve ${suffix}`;
        const prodSlug = `e2e-amber-smoke-${suffix}`;
        const prodSku = `E2E-AS-${suffix}`;

        // 1. Required-field validation on /admin/products/new
        await page.goto("/admin/products/new", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: /create product/i }).click();
        await expect(page.getByText(/required|please fix/i).first()).toBeVisible();

        // 2. Create real product
        await page.getByPlaceholder("Royal Oud").fill(prodName);
        await page.getByPlaceholder("royal-oud").fill(prodSlug);
        await page.getByPlaceholder(/Describe the fragrance/i).fill("Smoky ambergris E2E test extrait.");
        await page.locator("select").first().selectOption(String(fixtures.category._id));
        await page.getByPlaceholder("50ml", { exact: true }).fill("50ml");
        await page.getByPlaceholder("RO-50ML").fill(prodSku);
        await page.getByPlaceholder("1499").fill("1799");
        await page.locator('input[type="number"][step="1"]').first().fill("12");

        const createPromise = page.waitForResponse(
            (res) => res.url().includes("/api/admin/products") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /create product/i }).click();
        const createRes = await createPromise;
        expect(createRes.status()).toBe(201);
        const createdJson = await createRes.json();
        const createdId = createdJson.data.product._id;
        productIds.push(createdId);

        const editCatPromise = page.waitForResponse(
            (res) => res.url().includes("/api/admin/categories") && res.request().method() === "GET"
        );
        await page.waitForURL(new RegExp(`/admin/products/${createdId}/edit`));
        await editCatPromise;
        await expect(page.getByPlaceholder("Royal Oud")).toHaveValue(prodName);

        // 3. Edit product name & price -> persists across reload
        const nameInput = page.getByPlaceholder("Royal Oud");
        await nameInput.fill(updatedName);
        const priceInput = page.getByPlaceholder("1499");
        await priceInput.fill("1999");
        await expect(nameInput).toHaveValue(updatedName);
        await expect(priceInput).toHaveValue("1999");
        const updatePromise = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/products/${createdId}`) && res.request().method() === "PUT"
        );
        await page.getByRole("button", { name: /save product/i }).click();
        expect((await updatePromise).status()).toBe(200);
        await expect(page.getByText(/Product changes saved successfully/i)).toBeVisible();

        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.getByPlaceholder("Royal Oud")).toHaveValue(updatedName);
        await expect(page.getByPlaceholder("1499")).toHaveValue("1999");

        // 4. Appears in /admin/products search
        await page.goto("/admin/products", { waitUntil: "domcontentloaded" });
        const searchInput = page.getByPlaceholder(/search/i).first();
        await searchInput.fill(updatedName);
        await searchInput.press("Enter");
        await expect(page.getByText(updatedName).first()).toBeVisible();

        // 5. Update stock on /admin/inventory -> persists on reload
        await page.goto("/admin/inventory", { waitUntil: "domcontentloaded" });
        await page.getByPlaceholder(/search/i).first().fill(prodSku);
        const row = page.locator("tr", { hasText: prodSku }).first();
        await expect(row).toBeVisible();
        await row.locator('input[type="number"]').fill("19");
        const stockPromise = page.waitForResponse(
            (res) => res.url().includes("/variants/") && res.url().includes("/stock") && res.request().method() === "PATCH"
        );
        await row.getByRole("button", { name: /save/i }).click();
        expect((await stockPromise).status()).toBe(200);

        await page.reload({ waitUntil: "domcontentloaded" });
        await page.getByPlaceholder(/search/i).first().fill(prodSku);
        await expect(page.locator("tr", { hasText: prodSku }).first().locator('input[type="number"]')).toHaveValue("19");

        // 6. Deactivate product from /admin/products
        await page.goto("/admin/products", { waitUntil: "domcontentloaded" });
        await page.getByPlaceholder(/search/i).first().fill(updatedName);
        await page.getByPlaceholder(/search/i).first().press("Enter");
        const prodRow = page.locator("tr", { hasText: updatedName }).first();
        await expect(prodRow).toBeVisible();
        await prodRow.getByRole("button", { name: /deactivate/i }).click();
        const delPromise = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/products/${createdId}`) && res.request().method() === "DELETE"
        );
        await page.getByRole("button", { name: /^Confirm Deactivate$/i }).click();
        expect((await delPromise).status()).toBe(200);
        await expect(page.getByText(/has been deactivated/i)).toBeVisible();
    });
});

test.describe("Group C3 — Category & Collection Management (Real Backend)", () => {
    const categoryIds = [];
    const collectionIds = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ categoryIds, collectionIds });
    });

    test("creates, validates, edits, and persists categories and collections", async ({ page }) => {
        await injectSession(page, adminSession.token);
        const suffix = Date.now().toString().slice(-5);

        // Category validation + create + edit
        await page.goto("/admin/categories/new", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: /create category/i }).click();
        await expect(page.getByText(/category name is required/i)).toBeVisible();

        const catName = `E2E Attar ${suffix}`;
        const catSlug = `e2e-attar-${suffix}`;
        await page.getByPlaceholder("Eau de Parfum").fill(catName);
        await page.getByPlaceholder("eau-de-parfum").fill(catSlug);
        const catCreatePromise = page.waitForResponse(
            (res) => res.url().includes("/api/admin/categories") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /create category/i }).click();
        const catRes = await catCreatePromise;
        expect(catRes.status()).toBe(201);
        const catId = (await catRes.json()).data.category._id;
        categoryIds.push(catId);

        await page.goto(`/admin/categories/${catId}/edit`, { waitUntil: "domcontentloaded" });
        await page.getByPlaceholder("Eau de Parfum").fill(`${catName} Edited`);
        const catPutPromise = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/categories/${catId}`) && res.request().method() === "PUT"
        );
        await page.getByRole("button", { name: /save category/i }).click();
        expect((await catPutPromise).status()).toBe(200);

        await page.goto("/admin/categories", { waitUntil: "domcontentloaded" });
        await expect(page.getByText(`${catName} Edited`).first()).toBeVisible();

        // Category deactivate (isActive = false) -> reload persistence
        await page.goto(`/admin/categories/${catId}/edit`, { waitUntil: "domcontentloaded" });
        const catActiveCheckbox = page.getByLabel(/Active \(Visible on Storefront/i);
        await expect(catActiveCheckbox).toBeChecked();
        await catActiveCheckbox.uncheck();
        const catDeactPut = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/categories/${catId}`) && res.request().method() === "PUT"
        );
        await page.getByRole("button", { name: /save category/i }).click();
        expect((await catDeactPut).status()).toBe(200);

        await page.goto("/admin/categories", { waitUntil: "domcontentloaded" });
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.locator("tr", { hasText: `${catName} Edited` }).first().getByText("Inactive")).toBeVisible();

        // Category reactivate (isActive = true) -> reload persistence
        await page.goto(`/admin/categories/${catId}/edit`, { waitUntil: "domcontentloaded" });
        await expect(page.getByLabel(/Active \(Visible on Storefront/i)).not.toBeChecked();
        await page.getByLabel(/Active \(Visible on Storefront/i).check();
        const catReactPut = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/categories/${catId}`) && res.request().method() === "PUT"
        );
        await page.getByRole("button", { name: /save category/i }).click();
        expect((await catReactPut).status()).toBe(200);

        await page.goto("/admin/categories", { waitUntil: "domcontentloaded" });
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.locator("tr", { hasText: `${catName} Edited` }).first().getByText("Active", { exact: true })).toBeVisible();

        // Collection create + edit
        await page.goto("/admin/collections/new", { waitUntil: "domcontentloaded" });
        const colName = `E2E Heritage ${suffix}`;
        const colSlug = `e2e-heritage-${suffix}`;
        await page.getByPlaceholder("Royal Collection").fill(colName);
        await page.getByPlaceholder("royal-collection").fill(colSlug);
        const colCreatePromise = page.waitForResponse(
            (res) => res.url().includes("/api/admin/collections") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /create collection/i }).click();
        const colRes = await colCreatePromise;
        expect(colRes.status()).toBe(201);
        const colId = (await colRes.json()).data.collection._id;
        collectionIds.push(colId);

        await page.goto(`/admin/collections/${colId}/edit`, { waitUntil: "domcontentloaded" });
        await page.getByPlaceholder("Royal Collection").fill(`${colName} Edited`);
        const colPutPromise = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/collections/${colId}`) && res.request().method() === "PUT"
        );
        await page.getByRole("button", { name: /save collection/i }).click();
        expect((await colPutPromise).status()).toBe(200);

        await page.goto("/admin/collections", { waitUntil: "domcontentloaded" });
        await expect(page.getByText(`${colName} Edited`).first()).toBeVisible();

        // Collection inline Deactivate & Activate
        const colRow = page.locator("tr", { hasText: `${colName} Edited` }).first();
        await colRow.getByRole("button", { name: /^Deactivate$/i }).click();
        const colDeactivateRes = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/collections/${colId}`) && res.request().method() === "DELETE"
        );
        await page.getByRole("button", { name: /^Confirm Deactivate$/i }).click();
        expect((await colDeactivateRes).status()).toBe(200);
        await expect(page.getByText(/soft-deactivated/i)).toBeVisible();

        const colActivateRes = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/collections/${colId}`) && res.request().method() === "PUT"
        );
        await page.locator("tr", { hasText: `${colName} Edited` }).first().getByRole("button", { name: /^Activate$/i }).click();
        expect((await colActivateRes).status()).toBe(200);
        await expect(page.getByText(/has been reactivated/i)).toBeVisible();
    });
});

test.describe("Group C4 — Admin Order Management (Real Backend)", () => {
    const userIds = [];
    const orderNumbers = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ userIds, orderNumbers });
        adminSession = await getE2eAdminSession();
    });

    test("lists, searches, opens order detail, transitions Pending -> Confirmed -> Processing, and rejects invalid transition", async ({ page, request }) => {
        const { user } = await createE2eCustomer({
            name: "C4 Order Customer",
            email: `e2e.c4.${Date.now()}@gmail.com`
        });
        userIds.push(user._id);

        const order = await createE2eOrder({
            userId: user._id,
            product: fixtures.royalOud,
            orderNumber: `ORD-C4-${Date.now().toString().slice(-5)}`,
            orderStatus: "Pending"
        });
        orderNumbers.push(order.orderNumber);

        await injectSession(page, adminSession.token);
        await page.goto("/admin/orders", { waitUntil: "domcontentloaded" });
        await page.getByPlaceholder(/Search by order #/i).fill(order.orderNumber);
        await page.getByPlaceholder(/Search by order #/i).press("Enter");
        await expect(page.getByText(order.orderNumber).first()).toBeVisible();

        // Open order detail
        await page.goto(`/admin/orders/${order._id}`, { waitUntil: "domcontentloaded" });
        await expect(page.getByText(order.orderNumber).first()).toBeVisible();
        await expect(page.getByText("E2E Customer").first()).toBeVisible();

        // Transition Pending -> Confirmed -> Processing
        for (const nextStatus of ["Confirmed", "Processing"]) {
            const statusPromise = page.waitForResponse(
                (res) => res.url().includes(`/api/admin/orders/${order._id}/status`) && res.request().method() === "PATCH"
            );
            await page.getByRole("button", { name: new RegExp(`Mark ${nextStatus}|${nextStatus}`, "i") }).first().click();
            expect((await statusPromise).status()).toBe(200);
            await expect(page.getByText(new RegExp(`Order status updated to ${nextStatus}`, "i"))).toBeVisible();
        }

        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.getByText("Processing").first()).toBeVisible();

        // Invalid transition Processing -> Pending rejected by backend
        const invalidRes = await request.patch(`${E2E_API}/admin/orders/${order._id}/status`, {
            headers: { Authorization: `Bearer ${adminSession.token}` },
            data: { orderStatus: "Pending" }
        });
        expect(invalidRes.status()).toBe(409);
    });
});

test.describe("Group C5 — Coupon Management (Real Backend)", () => {
    const couponIds = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ couponIds });
    });

    test("validates, creates, edits, toggles active/inactive, and persists coupons", async ({ page }) => {
        await injectSession(page, adminSession.token);
        const code = `E2EC5_${Date.now().toString().slice(-4)}`;

        await page.goto("/admin/coupons/new", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: /create coupon/i }).click();
        await expect(page.getByText(/required|valid/i).first()).toBeVisible();

        await page.getByPlaceholder("WELCOME10").fill(code);
        await page.getByPlaceholder("10", { exact: true }).fill("15");
        await page.getByPlaceholder("999").fill("500");
        await page.getByPlaceholder("Unlimited").first().fill("50");
        await page.locator('input[type="datetime-local"]').nth(0).fill("2026-12-01T00:00");
        await page.locator('input[type="datetime-local"]').nth(1).fill("2027-12-31T23:59");

        const createPromise = page.waitForResponse(
            (res) => res.url().includes("/api/admin/coupons") && res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /create coupon/i }).click();
        const createRes = await createPromise;
        expect(createRes.status()).toBe(201);
        const couponId = (await createRes.json()).data.coupon._id;
        couponIds.push(couponId);

        await page.goto("/admin/coupons", { waitUntil: "domcontentloaded" });
        await expect(page.getByText(code).first()).toBeVisible();

        // Edit coupon value
        await page.goto(`/admin/coupons/${couponId}/edit`, { waitUntil: "domcontentloaded" });
        await page.getByPlaceholder("10", { exact: true }).fill("20");
        const putPromise = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/coupons/${couponId}`) && res.request().method() === "PUT"
        );
        await page.getByRole("button", { name: /save coupon/i }).click();
        expect((await putPromise).status()).toBe(200);

        await page.goto("/admin/coupons", { waitUntil: "domcontentloaded" });
        await expect(page.getByText("20%").first()).toBeVisible();

        // Coupon inline Deactivate & Activate
        const couponRow = page.locator("tr", { hasText: code }).first();
        await couponRow.getByRole("button", { name: /^Deactivate$/i }).click();
        const couponDeactivateRes = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/coupons/${couponId}`) && res.request().method() === "PUT"
        );
        await page.getByRole("button", { name: /^Confirm Deactivate$/i }).click();
        expect((await couponDeactivateRes).status()).toBe(200);
        await expect(page.getByText(/deactivated\. Usage history preserved/i)).toBeVisible();

        await page.locator("tr", { hasText: code }).first().getByRole("button", { name: /^Activate$/i }).click();
        const couponActivateRes = page.waitForResponse(
            (res) => res.url().includes(`/api/admin/coupons/${couponId}`) && res.request().method() === "PUT"
        );
        await page.getByRole("button", { name: /^Confirm Activate$/i }).click();
        expect((await couponActivateRes).status()).toBe(200);
        await expect(page.getByText(/activated\. Usage history preserved/i)).toBeVisible();
    });
});

test.describe("Group C6 — Dashboard, Analytics & Homepage Content (Real Backend)", () => {
    test("loads real dashboard/analytics stats and edits/saves/restores homepage announcement bar", async ({ page }) => {
        await injectSession(page, adminSession.token);

        // 1. Dashboard & Analytics real API checks
        const statsPromise = page.waitForResponse(
            (res) => res.url().includes("/api/admin/dashboard/stats") && res.request().method() === "GET"
        );
        await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
        expect((await statsPromise).status()).toBe(200);

        const analyticsPromise = page.waitForResponse(
            (res) => res.url().includes("/api/admin/dashboard/analytics") && res.request().method() === "GET"
        );
        await page.goto("/admin/analytics", { waitUntil: "domcontentloaded" });
        expect((await analyticsPromise).status()).toBe(200);

        // 2. Homepage Content retrieval, unsaved-changes warning, save, reload, and restore
        const contentGetPromise = page.waitForResponse(
            (res) => res.url().includes("/api/admin/content") && res.request().method() === "GET"
        );
        await page.goto("/admin/content", { waitUntil: "domcontentloaded" });
        const contentRes = await contentGetPromise;
        expect(contentRes.status()).toBe(200);
        const originalText = (await contentRes.json()).data?.content?.announcementBar?.text || "";

        const announcementInput = page.getByPlaceholder("Free shipping on orders above ₹999");
        const e2eText = `E2E Complimentary Shipping Above ₹999 (${Date.now().toString().slice(-4)})`;
        await announcementInput.fill(e2eText);
        await expect(page.getByText(/You have unsaved homepage content changes/i).first()).toBeVisible();

        const savePromise = page.waitForResponse(
            (res) => res.url().includes("/api/admin/content") && res.request().method() === "PUT"
        );
        await page.getByRole("button", { name: /Save Homepage Content/i }).first().click();
        expect((await savePromise).status()).toBe(200);
        await expect(page.getByText(/Homepage content saved and published/i)).toBeVisible();

        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.getByPlaceholder("Free shipping on orders above ₹999")).toHaveValue(e2eText);

        // Restore original announcement text cleanly
        await page.getByPlaceholder("Free shipping on orders above ₹999").fill(originalText);
        const restorePromise = page.waitForResponse(
            (res) => res.url().includes("/api/admin/content") && res.request().method() === "PUT"
        );
        await page.getByRole("button", { name: /Save Homepage Content/i }).first().click();
        expect((await restorePromise).status()).toBe(200);
    });
});

test.describe("Group C7 — Security Boundaries, Ownership & Token Invalidation", () => {
    const userIds = [];
    const orderNumbers = [];

    test.afterAll(async () => {
        await cleanupE2eRecords({ userIds, orderNumbers });
        adminSession = await getE2eAdminSession();
    });

    test("enforces 401/403 on admin endpoints, isolates customer order ownership, and invalidates JWT on logout", async ({ request }) => {
        // 1. Unauthenticated & malformed token -> 401
        for (const path of ["/admin/products", "/admin/orders", "/admin/dashboard/stats"]) {
            const noAuth = await request.get(`${E2E_API}${path}`);
            expect(noAuth.status()).toBe(401);

            const badAuth = await request.get(`${E2E_API}${path}`, {
                headers: { Authorization: "Bearer malformed.jwt.token" }
            });
            expect(badAuth.status()).toBe(401);
        }

        // 2. Cross-customer order ownership isolation (Customer A vs Customer B)
        const custA = await createE2eCustomer({
            name: "C7 Customer A",
            email: `e2e.c7a.${Date.now()}@gmail.com`
        });
        const custB = await createE2eCustomer({
            name: "C7 Customer B",
            email: `e2e.c7b.${Date.now()}@gmail.com`
        });
        userIds.push(custA.user._id, custB.user._id);

        const orderA = await createE2eOrder({
            userId: custA.user._id,
            product: fixtures.royalOud,
            orderNumber: `ORD-C7A-${Date.now().toString().slice(-5)}`,
            orderStatus: "Confirmed",
            paymentMethod: "Razorpay",
            paymentStatus: "Pending"
        });
        orderNumbers.push(orderA.orderNumber);

        // 1b. Expired JWT rejected (401) on both customer and admin protected APIs
        const expiredCustomerJwt = signExpiredJwt({
            userId: custA.user._id,
            role: "customer",
            tokenVersion: custA.user.tokenVersion ?? 0
        });
        const expiredAdminJwt = signExpiredJwt({
            userId: adminSession.admin._id,
            role: "admin",
            tokenVersion: adminSession.admin.tokenVersion ?? 0
        });
        for (const path of ["/auth/profile", "/orders"]) {
            const expCustRes = await request.get(`${E2E_API}${path}`, {
                headers: { Authorization: `Bearer ${expiredCustomerJwt}` }
            });
            expect(expCustRes.status()).toBe(401);
        }
        for (const path of ["/admin/dashboard/stats", "/admin/products"]) {
            const expAdminRes = await request.get(`${E2E_API}${path}`, {
                headers: { Authorization: `Bearer ${expiredAdminJwt}` }
            });
            expect(expAdminRes.status()).toBe(401);
        }

        // Customer B cannot read, cancel, or initiate payment for Customer A's order
        const readRes = await request.get(`${E2E_API}/orders/${orderA.orderNumber}`, {
            headers: { Authorization: `Bearer ${custB.token}` }
        });
        expect([403, 404]).toContain(readRes.status());

        const cancelRes = await request.patch(`${E2E_API}/orders/${orderA.orderNumber}/cancel`, {
            headers: { Authorization: `Bearer ${custB.token}` },
            data: { reason: "Unauthorized attempt" }
        });
        expect([403, 404]).toContain(cancelRes.status());

        const payRes = await request.post(`${E2E_API}/payments/razorpay/create-order`, {
            headers: { Authorization: `Bearer ${custB.token}` },
            data: { orderNumber: orderA.orderNumber }
        });
        expect([403, 404]).toContain(payRes.status());

        // 3. Customer cannot mutate admin categories/orders
        const catMutate = await request.post(`${E2E_API}/admin/categories`, {
            headers: { Authorization: `Bearer ${custA.token}` },
            data: { name: "Illegal Cat", slug: "illegal-cat" }
        });
        expect(catMutate.status()).toBe(403);

        const statusMutate = await request.patch(`${E2E_API}/admin/orders/${orderA._id}/status`, {
            headers: { Authorization: `Bearer ${custA.token}` },
            data: { orderStatus: "Delivered" }
        });
        expect(statusMutate.status()).toBe(403);

        // 4. Server-side logout invalidates JWT (tokenVersion increment)
        const logoutRes = await request.post(`${E2E_API}/auth/logout`, {
            headers: { Authorization: `Bearer ${custA.token}` }
        });
        expect(logoutRes.status()).toBe(200);

        const reusedRes = await request.get(`${E2E_API}/auth/profile`, {
            headers: { Authorization: `Bearer ${custA.token}` }
        });
        expect(reusedRes.status()).toBe(401);
    });
});
