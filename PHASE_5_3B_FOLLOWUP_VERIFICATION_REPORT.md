# Phase 5.3B — Follow-up Verification & Stabilization Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Date:** 2026-12-23  
**Scope:** Follow-up verification of public-route 404s, Razorpay mock boundaries, shipping threshold rule, E2E DB cleanup, and full regression testing.

---

## 1. Task 1 — Public Route 404 Investigation & Resolution

### Reproduction & Exact Failed Resource URLs
Reproducing `Storefront Public Pages & Navigation › all public routes load without console/page errors or 5xx API failures` (`frontend/e2e/storefront-and-admin.spec.js:60`) and inspecting `trace.zip` (`1-trace.network`) captured the two 404 responses:
1. `GET http://localhost:5055/api/products/atelier-discovery-set` → `404 Not Found` (from `http://localhost:5174/`)
2. `GET http://localhost:5055/api/products/atelier-discovery-set` → `404 Not Found` (duplicate request from React `StrictMode` double-effect in dev server)

### Root Cause & Comparison with Phase 5.3A
- `frontend/src/pages/HomePage.jsx:181` unconditionally requests `API.get("/products/atelier-discovery-set")` inside `Promise.allSettled([...])` to hydrate the Discovery Set section, and `Navbar.jsx` links directly to `/product/atelier-discovery-set`.
- `Backend/scripts/startE2eServer.js` previously only seeded `e2e-royal-oud` (inside `if (activeProducts === 0)`) and did not seed `atelier-discovery-set`. When `perfume_store_test` lacked `atelier-discovery-set`, `/` emitted two 404 console errors and clicking the Discovery Set CTA in the navbar would lead to a missing product page.
- **Fix:** Updated `Backend/scripts/startE2eServer.js` to idempotently upsert `atelier-discovery-set` (`$setOnInsert`, price `49900` paise / `5 x 2ml`, `stock: 25`) on startup. No console errors were suppressed and no test assertions were weakened.

---

## 2. Task 2 — Razorpay Mock Boundaries (Group B7)

Inspected `frontend/e2e/customer-journeys.spec.js` (lines 356–490) and `frontend/src/pages/CheckoutPage.jsx` (lines 258–340):
- **Intercepted in Browser:**
  - `https://checkout.razorpay.com/**` (aborted so external SDK cannot overwrite `window.Razorpay`).
  - `window.Razorpay` replaced with `MockRazorpay` supporting `ondismiss` and `handler` callback modes.
  - `POST **/api/payments/razorpay/create-order` (returns mocked `razorpayOrderId`, `amount`, `currency`, `keyId`).
  - `POST **/api/payments/razorpay/verify` (returns `400 INVALID_PAYMENT_SIGNATURE` in fail mode, `200` in success mode).
  - `POST **/api/orders/checkout` is mocked **only** for steps 1–2 (modal dismissal & signature failure) via `mockCheckoutHandler` so repeated clicks on the same checkout page can be tested without emptying the cart on step 1.
- **Reaches Isolated E2E Backend (`localhost:5055`):**
  - Product fetch, cart add (`POST /api/cart/items`), address save (`POST /api/users/addresses`), and **step 3's final `POST /api/orders/checkout`** (after `page.unroute("**/api/orders/checkout", mockCheckoutHandler)`).
- **Real Transaction & Duplicate Protection:**
  - No real Razorpay transaction is possible (`keyId: "rzp_test_mock"`, external script aborted).
  - `CheckoutPage.jsx` disables the Pay button (`placingOrder = true` → `"Processing Order..."`) while checkout/modal is active; B7 also asserts `mockCheckoutCount` increments strictly once per click (`1`, then `2`).

---

## 3. Task 3 — Shipping Threshold Rule Verification (Mismatch Reported)

- **Established Business Rule (from prompt):**
  - `₹49` shipping **below or at `₹999`** (`<= 99900` paise).
  - Free shipping **above `₹999`** (`> 99900` paise).
  - Calculation based on subtotal after discount (`netMerchandise = Math.max(0, subtotal - discount)`).
- **Actual Implementation Found:**
  - `Backend/Controllers/orderController.js:365`: `const shippingCharge = netMerchandise >= freeShippingThreshold ? 0 : defaultShippingCharge;` (`freeShippingThreshold ?? 99900`, `defaultShippingCharge ?? 4900`).
  - `frontend/src/pages/CheckoutPage.jsx:159`: `const shippingCharge = items.length === 0 ? 0 : netMerchandise >= threshold ? 0 : defaultShipping;` (`threshold = 99900`, `defaultShipping = 4900`).
- **Assessment:**
  - Subtotal-after-discount (`netMerchandise`) **matches** the rule.
  - **Boundary mismatch identified:** Both backend and frontend currently use `>= 99900` (meaning **exactly `₹999` gets Free shipping**, and `< ₹999` gets `₹49`), whereas the stated rule specifies `₹49` **at or below `₹999`** and Free **above `₹999`** (`> 99900`). Per instructions, business logic was **not modified** and this mismatch is reported for review before any change.

---

## 4. Task 4 — E2E Database Cleanup & Isolation Verification

Inspected `frontend/e2e/helpers/e2eDb.js`:
- **Connection Guard:** `connectE2eDb()` requires `TEST_MONGO_URI`, rejects `TEST_MONGO_URI === MONGO_URI`, and verifies `mongoose.connection.name !== "test"`.
- **Database Name:** Isolated E2E runs target `perfume_store_test` (`MONGO_URI` dev database `test` is never accessed).
- **Targeted Cleanup (`cleanupE2eRecords`):** Removes only documents matching the test-created `userIds`, `emails`, `couponIds`, and `orderNumbers` across `Cart`, `Wishlist`, `CouponUsage`, `Order`, `User`, and `Coupon`. Collections are never dropped or reset, leaving unrelated records intact.

---

## 5. Task 5 — Regression Test Results

| Check | Command | Result |
|---|---|---|
| Public-route Playwright test | `npx playwright test e2e/storefront-and-admin.spec.js -g "all public routes load" --reporter=list` | **1 passed, 0 failed** (10.9s) |
| Complete Playwright suite | `npx playwright test --reporter=list` (with `E2E_ADMIN_*`) | **19 passed, 1 failed** (4.6m) — only the known Group C `admin product CRUD... (mocked admin APIs)` failure remains (deferred to Phase 5.3C) |
| Backend integration tests | `Set-Location e:\fragrance-store\Backend; npm test` | **27 passed, 0 failed, 0 skipped** (16 suites, 55516.60ms) |
| Frontend Vitest | `Set-Location e:\fragrance-store\frontend; npm test` | **22 passed, 0 failed** (11 files, 78.07s) |
| Frontend ESLint | `Set-Location e:\fragrance-store\frontend; npm run lint` | **0 errors, 0 warnings** |
| Frontend production build | `$env:VITE_API_URL="https://api.example.com/api"; npx vite build` | **Succeeded** (`2790 modules`, 7.73s) |

---

## 6. Files Changed & Remaining Limitations

- **Modified:** `Backend/scripts/startE2eServer.js` (idempotent `atelier-discovery-set` E2E fixture).
- **Created:** `PHASE_5_3B_FOLLOWUP_VERIFICATION_REPORT.md`.
- **Remaining Limitations / Pending Decisions:**
  1. Confirm whether `>= 99900` (free at ₹999) or `> 99900` (free strictly above ₹999) should be the canonical shipping rule.
  2. Group C (`admin product CRUD... (mocked admin APIs)`) remains deferred to Phase 5.3C.
