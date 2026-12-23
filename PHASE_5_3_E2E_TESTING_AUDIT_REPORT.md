# Phase 5.3 — E2E Testing Audit Report (Audit Only)

**Project:** Aurelia — Maison de Parfum  
**Location:** `E:\fragrance-store`  
**Date:** 2026-12-23  
**Mode:** Read-Only Audit (No Code, Test, Config, or Git Changes)

---

## 1. Executive Summary

Aurelia has a **strong backend integration suite** (`Backend/tests/integration.test.js` — 27 tests across 16 suites running against `TEST_MONGO_URI`) and a **solid Vitest unit/component suite** (`frontend/src/test/` — 11 files, 22 tests). However, the **browser-level Playwright E2E suite** (`frontend/e2e/storefront-and-admin.spec.js`, 12 tests) is currently **smoke-heavy and mock-reliant**:
- Most interactive customer & admin journeys (registration, logout, search/filter/sort, wishlist, coupon apply, Razorpay test-mode flow, order tracking timeline, customer self-cancellation, real admin CRUD mutations, and unauthorized route redirects) are **missing** or **only page-load checks** in Playwright.
- **Critical Environment Risk:** `frontend/playwright.config.js` has no `webServer` configuration and relies on whatever backend `localhost:5000` is running (`Backend/.env` points `MONGO_URI` to the development/primary DB, not `TEST_MONGO_URI`), meaning live-API Playwright tests share state with the dev DB and can hit `express-rate-limit` (`429`) when run back-to-back.

---

## 2. Existing Testing Infrastructure

| Layer | Tooling & Config | Scripts | Status & Observations |
|---|---|---|---|
| **Playwright E2E** | `@playwright/test` `1.66.1`, `chromium-1260` installed (`ms-playwright`); `frontend/playwright.config.js` (`testDir: "./e2e"`, `baseURL: "http://localhost:5173"`, `timeout: 45_000`, `retries: 0`, `headless: true`, `screenshot: "only-on-failure"`, `trace: "retain-on-failure"`) | `frontend/package.json`: `"test:e2e": "playwright test"` | **Installed & Configured**, but lacks `webServer` auto-start, `workers: 1` enforcement in config, and dedicated test-DB backend startup. |
| **Vitest (Frontend)** | `vitest` + `happy-dom` + `@testing-library/react` + `@testing-library/user-event` (`frontend/vitest.config.js`) | `frontend/package.json`: `"test": "vitest run"` | **Healthy** (11 files, 22 tests passing). |
| **Backend Integration** | Node `node --test` (`Backend/tests/integration.test.js`) against `TEST_MONGO_URI` | `Backend/package.json`: `"test": "node --test tests/integration.test.js"` | **Healthy** (27 tests across 16 suites passing against isolated `TEST_MONGO_URI`). |

---

## 3. Customer Journey E2E Coverage Matrix

| # | Journey | Existing File | Coverage | Evidence |
|---|---|---|---|---|
| 1 | Customer registration (`/login` Create Account tab) | `storefront-and-admin.spec.js` | **Missing** | Only `/login` sign-in with mocked `/api/auth/login` is tested (L211–215); registration flow is not exercised in E2E (covered at API level in `integration.test.js`). |
| 2 | Customer login & logout | `storefront-and-admin.spec.js` | **Partial** | Mocked login is tested (L145–215); browser UI **logout** (and `POST /api/auth/logout` revocation in browser) is **Missing** in E2E (covered in `contexts.test.jsx` / `authSync.test.jsx`). |
| 3 | Product listing & product details | `storefront-and-admin.spec.js` | **Partial** | `/shop` -> first `/product/:slug` click & `<h1>` visibility is tested (L76–91), **but variant/size selection click and price/SKU update are NOT actually asserted in Playwright** (covered in `ProductDetailPage.test.jsx`). |
| 4 | Search, filtering & sorting | `ShopPage.test.jsx` | **Missing (E2E)** | URL filter sync is tested in Vitest (`ShopPage.test.jsx`), but Playwright does not test search box, sidebar filters, sort dropdown, or pagination. |
| 5 | Cart operations (add, qty +/-, remove, drawer) | `storefront-and-admin.spec.js` | **Partial** | Add-to-bag uses a mocked `/api/cart` with fallback `fetch` (L217–228); quantity increment/decrement, item removal, and `CartSuggestions` are **Missing** in E2E. |
| 6 | Wishlist operations | `contexts.test.jsx` | **Missing (E2E)** | No Playwright test adds/removes wishlist items or visits `/wishlist`. |
| 7 | Coupon application | `CheckoutPage.test.jsx` | **Missing (E2E)** | Covered in Vitest (`CheckoutPage.test.jsx`), **Missing** in Playwright. |
| 8 | Checkout form validation | `CheckoutPage.test.jsx` | **Missing (E2E)** | Invalid PIN / missing-field accessible errors are tested in Vitest, **Missing** in Playwright. |
| 9 | COD order placement | `storefront-and-admin.spec.js` | **Partial (Mocked)** | Tested with mocked `/api/orders/checkout` & `/api/orders/my` (L190–248); no real backend E2E checkout test exists. |
| 10 | Razorpay test-mode checkout | `integration.test.js` | **Missing (E2E)** | No Playwright test opens/mocks `window.Razorpay` modal, verifies `/payments/razorpay/create-order` + `/verify`, or tests modal dismiss/failure. |
| 11 | Order history & order details | `storefront-and-admin.spec.js` | **Partial (Mocked)** | Asserts `ORD-E2E-1001` visible on `/orders` (L249); navigating to `/orders/:orderId` and inspecting items/address/payment/totals is **Missing**. |
| 12 | Order tracking timeline | — | **Missing (E2E)** | `/orders/:orderId` vertical tracking timeline is not tested in Playwright or Vitest. |
| 13 | Customer self-cancellation | `integration.test.js` | **Missing (E2E)** | Covered in `integration.test.js` API suite, **Missing** in Playwright UI (`CancelOrderModal`). |

---

## 4. Admin Journey E2E Coverage Matrix

| # | Journey | Existing File | Coverage | Evidence |
|---|---|---|---|---|
| 1 | Admin login | `storefront-and-admin.spec.js` | **Partial** | Live `/admin/login` is tested (L275–281), **but uses hardcoded placeholder admin credentials (`admin@example.com`)** instead of env-driven test fixtures. |
| 2 | Unauthorized admin route access | `AdminRoute.test.jsx`, `integration.test.js` | **Missing (E2E)** | Covered in Vitest (`AdminRoute.test.jsx`) & Backend (`integration.test.js`), **Missing** in Playwright browser navigation. |
| 3 | Product creation, editing & deletion | `storefront-and-admin.spec.js` | **Partial (Mocked)** | Only mocks `GET /api/admin/products` and asserts `"Royal Oud"` is visible (L320–389); create/edit/delete form submissions are **Missing**. |
| 4 | Category management | `storefront-and-admin.spec.js` | **Partial (Load Only)** | Route `/admin/categories` loads (L283–288); create/edit/delete interactions are **Missing**. |
| 5 | Collection management | `storefront-and-admin.spec.js` | **Partial (Load Only)** | Route `/admin/collections` loads (L283–288); CRUD interactions are **Missing**. |
| 6 | Order management & status updates | `storefront-and-admin.spec.js` | **Partial (Load Only)** | Route `/admin/orders` loads; status transition & COD payment confirmation UI are **Missing**. |
| 7 | Coupon management | `storefront-and-admin.spec.js` | **Partial (Load Only)** | Route `/admin/coupons` loads; create/edit/delete coupon UI is **Missing**. |
| 8 | Admin dashboard & analytics | `storefront-and-admin.spec.js` | **Partial (Load Only)** | `/admin/dashboard` and `/admin/analytics` load; metric/chart assertions are **Missing**. |
| 9 | Homepage content management | `storefront-and-admin.spec.js` | **Partial (Mocked Load)** | `/admin/content` heading is checked with mocked `GET` (L394–395); saving announcement/banner/offer changes is **Missing**. |

---

## 5. Security & Reliability E2E Coverage Matrix

| Scenario | Existing Coverage | E2E Status | Evidence |
|---|---|---|---|
| Unauthenticated API & page access | `integration.test.js`, `AdminRoute.test.jsx` | **Missing (E2E)** | No Playwright check for `/checkout`, `/orders`, `/account`, or `/admin/*` redirects when unauthenticated. |
| Customer access to another customer's orders | `integration.test.js` | **Missing (E2E)** | Covered in backend API tests only. |
| Customer attempting admin UI access | `AdminRoute.test.jsx` | **Missing (E2E)** | Covered in Vitest only. |
| Invalid / expired auth tokens | `authSync.test.jsx`, `integration.test.js` | **Missing (E2E)** | Tested in Vitest (`aurelia:auth-expired`), not in real browser E2E. |
| API failures & network errors (`429`, timeouts) | `storefront-and-admin.spec.js` (L93–108), `apiTimeout.test.jsx` | **Partial** | Mocked `429` on `/shop` is in Playwright; `500`/timeout UI recovery is only in Vitest. |
| Checkout duplicate submission prevention | `apiTimeout.test.jsx`, `integration.test.js` | **Missing (E2E)** | Tested in Vitest & Backend, not in Playwright. |
| Payment failure & retry behavior | `CheckoutPage.jsx` (`modal.ondismiss`) | **Missing (E2E)** | Not tested in Playwright or Vitest. |
| Browser refresh & session persistence | — | **Missing (E2E)** | No Playwright `page.reload()` test verifying JWT + cart/auth persistence. |

---

## 6. Environment & Configuration Risks

1. **High — Live Backend Playwright Tests Target `MONGO_URI` (Non-Isolated DB) & Share Rate-Limit Budget:**
   - `storefront-and-admin.spec.js` Tests 1, 2, and 5 hit whatever backend is running on `localhost:5000` (which uses `Backend/.env` `MONGO_URI`, not `TEST_MONGO_URI`). Repeated runs can trip `authLimiter` (`10/15m`) or `generalApiLimiter` (`200/15m`), causing flaky `429` failures.
2. **Medium — No `webServer` or `workers: 1` in `playwright.config.js`:**
   - Running `npm run test:e2e` fails if `5173` isn't manually started beforehand, and parallel workers against a single backend could cause shared-state conflicts if DB-mutating E2E tests are added.
3. **Medium — Hardcoded Admin Credentials in `storefront-and-admin.spec.js` (L276–277):**
   - Uses literal `admin@example.com` / `Admin@123456` instead of `process.env.E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` or isolated seeded test fixtures.
4. **Low — `networkidle` Usage in Lines 218 & 234:**
   - `Customer Auth, Cart & Mocked Checkout Flow` still uses `waitUntil: "networkidle"` on `/shop` and `/checkout`, which is prone to timeouts if external assets/fonts stall.

---

## 7. Prioritized Findings

- **High:** Missing E2E coverage for Razorpay test-mode checkout/failure, order details/tracking, customer cancellation, admin CRUD mutations, and isolated `TEST_MONGO_URI` E2E test server wiring.
- **Medium:** Missing E2E coverage for registration, logout, search/filter/sort, wishlist, coupons, unauthorized/session-expiry redirects, and `page.reload()` persistence; `playwright.config.js` lacks `webServer` & explicit `workers: 1`; hardcoded admin test credentials in spec.
- **Low:** Remaining `waitUntil: "networkidle"` in `storefront-and-admin.spec.js` lines 218 & 234.

---

## 8. Recommended Implementation Groups (For Future Phase 5.3A / 5.3B)

1. **Group A — E2E Harness & Isolation:** Configure `playwright.config.js` (`workers: 1`, optional isolated test-backend/preview startup against `TEST_MONGO_URI`), env-based test credentials, and replace `networkidle` with deterministic locators.
2. **Group B — Customer Journey E2E Suite:** Registration, login/logout, `page.reload()` persistence, search/filter/sort, variant selection, cart qty/remove, wishlist, coupon apply, COD + mocked Razorpay success/dismiss/failure, `/orders/:orderId` tracking, and self-cancellation.
3. **Group C — Admin & Security E2E Suite:** Unauthorized/customer redirect from `/admin/*`, expired-token (`401`) UI sync, admin product/category/collection/coupon CRUD, order status update, and homepage content save.

---

## 9. Safe Command to Run Current E2E Suite

Ensure `Backend` (`npm start` in `Backend/`) and `frontend` preview (`$env:VITE_API_URL="http://localhost:5000/api"; npx vite preview --port 5173` in `frontend/`) are running, then execute:

```powershell
Set-Location e:\fragrance-store\frontend
npx playwright test --reporter=list
```
