# Phase 5.3B — Customer Journey E2E Testing Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Date:** 2026-12-23  
**Scope:** Customer-facing End-to-End browser tests (Groups B1–B8)

---

## 1. Executive Summary

Phase 5.3B implemented comprehensive customer-facing Playwright E2E tests (`frontend/e2e/customer-journeys.spec.js`) covering authentication, product discovery, cart & wishlist persistence, coupon validation, India checkout validation & shipping thresholds, real COD order placement, Razorpay test-mode browser flows (mocked `window.Razorpay`), and customer order self-cancellation.

All **8/8** tests in `frontend/e2e/customer-journeys.spec.js` passed against the isolated E2E backend (`http://localhost:5055` connected to `perfume_store_test`). In the full 20-test Playwright run, **18 passed and 2 failed** (both failures are in `frontend/e2e/storefront-and-admin.spec.js`: the known Group C mocked admin product CRUD failure intentionally deferred to Phase 5.3C, and two `404 (Not Found)` console resource errors on `all public routes load`).

---

## 2. Files Created & Modified

### Created
- `frontend/e2e/helpers/e2eDb.js` — Isolated E2E MongoDB helper (`TEST_MONGO_URI` / `perfume_store_test` only), catalog fixture seeding (`e2e-royal-oud`, `e2e-velvet-mist`), customer/coupon/order fixture creation, and targeted record cleanup.
- `frontend/e2e/customer-journeys.spec.js` — 8 Playwright E2E test suites covering Groups B1–B8.
- `PHASE_5_3B_CUSTOMER_JOURNEY_E2E_REPORT.md` — This report.

### Modified
- `frontend/e2e/storefront-and-admin.spec.js` — Updated the mocked customer orders route from `**/api/orders/my**` to `(url) => url.pathname === "/api/orders"` so it matches `OrdersPage.jsx` (`GET /api/orders`) without intercepting `POST /api/orders/checkout`. Left the Group C admin product CRUD test untouched as instructed.
- `Backend/scripts/startE2eServer.js` — Set `E2E_GENERAL_RATE_LIMIT_MAX` (default `2000`) for the isolated `NODE_ENV=test` E2E server on port `5055`.
- `Backend/Middleware/rateLimitMiddleware.js` — Honored `E2E_GENERAL_RATE_LIMIT_MAX` on `generalApiLimiter` **only** when `process.env.NODE_ENV === "test"`, preserving the `200` req / 15 min limit in `development` and `production` and keeping `authLimiter` (`10`), `paymentLimiter` (`20`), and `publicFormLimiter` (`5`) unchanged.

---

## 3. E2E Database Isolation & Fixture Architecture

- `frontend/e2e/helpers/e2eDb.js` connects strictly to `TEST_MONGO_URI` from `Backend/.env` and throws immediately if `TEST_MONGO_URI` is missing, equals `MONGO_URI`, or resolves to `mongoose.connection.name === "test"`.
- `cleanupE2eRecords({ userIds, emails, couponIds, orderNumbers })` deletes only documents created by the E2E tests (users, carts, wishlists, orders, coupons), never dropping or resetting collections.
- Groups B3–B8 authenticate via real `jsonwebtoken`-signed tokens (`injectCustomerSession`) for newly created `perfume_store_test` customers so `authLimiter` (`10` req / 15 min) is reserved for Group B1's real UI signup/login/logout flows.

---

## 4. Customer Journey Coverage Matrix (Groups B1–B8)

| Group | Scenario | File & Line | Status |
|---|---|---|---|
| **B1** | Unauthenticated redirect/prompt on protected routes (`/checkout`, `/orders`) | `customer-journeys.spec.js:34` | PASS |
| **B1** | Real UI signup, duplicate email rejection, logout, invalid login, valid login, and refresh persistence | `customer-journeys.spec.js:45` | PASS |
| **B2** | Product search (`Velvet Mist`), clear search, sort (`price_desc`), product detail & variant switch (`50ml` → `100ml`, SKU & price update) | `customer-journeys.spec.js:107` | PASS |
| **B3** | Add to bag, quantity `+/-`, cart persistence across reload, remove item, wishlist add/reload persistence/remove | `customer-journeys.spec.js:142` | PASS |
| **B4 & B5** | Invalid phone/PIN validation, `₹49` shipping (`< ₹999`) vs `Free` shipping (`>= ₹999`), valid coupon discount, invalid/expired coupon rejection, coupon removal | `customer-journeys.spec.js:224` | PASS |
| **B6** | Real COD order placement (`POST /api/orders/checkout`), cart cleared, order visible in `/orders` & `/orders/:orderNumber` | `customer-journeys.spec.js:303` | PASS |
| **B7** | Razorpay test-mode browser flow: modal `ondismiss` message, signature verification `400` error, verification `200` redirect without duplicate checkout | `customer-journeys.spec.js:356` | PASS |
| **B8** | Self-cancellation of `Confirmed` order via `CancelOrderModal`, `Processing` order not cancellable, status/timeline update | `customer-journeys.spec.js:493` | PASS |

---

## 5. Real Backend vs. Mocked Boundary Matrix

| Flow | Backend / DB | External / Browser Mocks |
|---|---|---|
| **B1–B6, B8** | 100% real isolated E2E backend (`localhost:5055`, `perfume_store_test`) | None |
| **B7 (Razorpay)** | Real cart & real final `POST /api/orders/checkout` (step 3) | `https://checkout.razorpay.com/**` aborted; `window.Razorpay`, `/api/payments/razorpay/create-order`, `/api/payments/razorpay/verify`, and `POST /api/orders/checkout` (steps 1–2 only) mocked in browser |

---

## 6. Verification Commands & Exact Results

### 6.1 Backend Integration Tests
- **Command:** `Set-Location e:\fragrance-store\Backend; npm test`
- **Result:** **27 passed, 0 failed, 0 skipped** (16 suites, duration `29649.90ms`).

### 6.2 Frontend Unit & Component Tests (Vitest)
- **Command:** `Set-Location e:\fragrance-store\frontend; npm test`
- **Result:** **22 passed, 0 failed** across **11 test files** (duration `28.65s`).

### 6.3 Frontend ESLint
- **Command:** `Set-Location e:\fragrance-store\frontend; npm run lint`
- **Result:** **0 errors, 0 warnings**.

### 6.4 Frontend Production Build
- **Command:** `Set-Location e:\fragrance-store\frontend; $env:VITE_API_URL="https://api.example.com/api"; npx vite build`
- **Result:** **Succeeded** (`2790 modules transformed`, built in `10.09s`).

### 6.5 Full Playwright E2E Suite
- **Command:** `Set-Location e:\fragrance-store\frontend; $env:E2E_ADMIN_EMAIL="e2e-admin@aurelia-test.invalid"; $env:E2E_ADMIN_PASSWORD="E2eAdminPass#2026"; npx playwright test --reporter=list`
- **Result:** **18 passed, 2 failed** (duration `4.4m`):
  - `e2e/customer-journeys.spec.js`: **8 passed, 0 failed** (Groups B1–B8).
  - `e2e/storefront-and-admin.spec.js`: **10 passed, 2 failed**:
    1. `Storefront Public Pages & Navigation › all public routes load without console/page errors or 5xx API failures` (`storefront-and-admin.spec.js:60`) — failed with 2 `Failed to load resource: the server responded with a status of 404 (Not Found)` console errors.
    2. `Admin Authentication & Pages › admin product CRUD, inventory update, and homepage content save interactions (mocked admin APIs)` (`storefront-and-admin.spec.js:298`) — known Group C failure deferred to Phase 5.3C.

---

## 7. Safeguards & Next Steps

- Phase 5.3A database isolation (`TEST_MONGO_URI` / `perfume_store_test`, no fallback to `MONGO_URI`) and Phase 5.2B reliability fixes remain intact.
- Production rate limits were not weakened (`E2E_GENERAL_RATE_LIMIT_MAX` applies strictly when `NODE_ENV === "test"`).
- No git commit, push, or deployment was performed.
- **Next:** Await review before proceeding to **Phase 5.3C — Admin Journey E2E Testing** (and resolving the 2 public-route 404s if needed).
