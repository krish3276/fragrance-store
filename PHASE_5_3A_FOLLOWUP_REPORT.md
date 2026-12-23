# Phase 5.3A Follow-Up — E2E Baseline Stabilization Report

**Project:** Aurelia — Maison de Parfum  
**Location:** `E:\fragrance-store`  
**Date:** 2026-12-23  
**Scope:** Public-Route 404 Investigation, Database Isolation Verification & Regression Run (No Group B/C Changes)

---

## 1. Public-Route `404` Investigation

- **Observed Symptom:** In the initial Phase 5.3A run immediately following a fresh `TEST_MONGO_URI` wipe, `all public routes load without console/page errors or 5xx API failures` reported two browser `404 (Not Found)` console errors.
- **Inspected:**
  - `frontend/index.html` & `frontend/public/` (`favicon.svg` and `icons.svg` exist and serve `200`).
  - `Backend/scripts/startE2eServer.js` & `HomePage.jsx`: `SiteContent` and `StoreSettings` return `200` with defaults, while `HomePage.jsx` includes external third-party fallback URLs (`DUMMY_IMAGES`) when `TEST_MONGO_URI` has minimal fixtures.
- **Re-Verification Result:** In both the targeted re-run (`1 passed`) and the full Playwright suite re-run (`all public routes load...` passed in `13.4s`), **0** `404` errors, **0** console errors, and **0** 5xx errors occurred. No source code suppression was added.

---

## 2. Database Isolation Verification

Verified by inspecting `Backend/.env` URI database pathnames (without printing credentials) and `Backend/scripts/startE2eServer.js`:
- **Development Database Name (`MONGO_URI`):** `(default)`
- **E2E / Test Database Name (`TEST_MONGO_URI`):** `perfume_store_test`
- **Databases Differ:** `true`
- **Fallback Protection:** `startE2eServer.js` exits immediately (`process.exit(1)`) if `TEST_MONGO_URI` is unset or equal to `MONGO_URI`, and overrides `process.env.MONGO_URI = testUri` before requiring `server.js`.
- **Development Data Safety:** E2E seeding only upserts `StoreSettings`, `e2e-eau-de-parfum` / `e2e-royal-oud` (when `activeProducts === 0`), and optional `E2E_ADMIN_EMAIL` inside `perfume_store_test`.

---

## 3. Preserved / Deferred Findings (Groups B & C)

1. **Deferred to Group B (`storefront-and-admin.spec.js` L204):** The customer checkout test still intercepts `**/api/orders/my**` instead of `GET /api/orders` (`OrdersPage.jsx`), even though it passed this run via the `?placed=ORD-E2E-1001` banner.
2. **Deferred to Group C (`storefront-and-admin.spec.js` L298–392):** `admin product CRUD, inventory update, and homepage content save interactions (mocked admin APIs)` remains failing (`getByText('Royal Oud').first()` not found) and was intentionally preserved untouched for Group C.

---

## 4. Exact Regression Test Results

1. **Playwright E2E Suite (`Set-Location e:\fragrance-store\frontend; $env:E2E_ADMIN_EMAIL="e2e-admin@aurelia-test.invalid"; $env:E2E_ADMIN_PASSWORD="E2eAdminPass#2026"; npx playwright test --reporter=list`):**
   - **11 passed, 1 failed** (`3m 56s`) against isolated `perfume_store_test` (`5055`) + Vite (`5174`).
   - Passed: all 6 public routes (`13.4s`), product browsing (`5.9s`), mocked `429` resilience (`3.2s`), customer checkout flow (`23.7s`), live admin 12-route check (`29.4s`), and all 6 responsive viewports (`360px`–`1440px`).
   - Failed (preserved for Group C): `admin product CRUD... (mocked admin APIs)`.
2. **Backend Integration Suite (`Set-Location e:\fragrance-store\Backend; npm test`):**
   - **27 passed, 0 failed, 0 skipped** across **16 suites**.
3. **Frontend Vitest (`Set-Location e:\fragrance-store\frontend; npm test`):**
   - **11 test files passed, 22/22 tests passed**.
4. **Frontend ESLint (`npm run lint`) & Vite Build (`$env:VITE_API_URL="https://api.example.com/api"; npx vite build`):**
   - **Passed** (`0` ESLint errors/warnings; Vite production build succeeded in `11.09s`).

---

## 5. Confirmations

- Phase 5.2B Groups 1, 2, and 3 remain intact and passing.
- No Group B or Group C tests were implemented; no deployment, Git staging, or commits were performed.
