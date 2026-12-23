# Phase 5.3A — E2E Harness & Test Environment Isolation Report

**Project:** Aurelia — Maison de Parfum  
**Location:** `E:\fragrance-store`  
**Date:** 2026-12-23  
**Scope:** E2E Infrastructure, `TEST_MONGO_URI` Isolation, Env-Driven Credentials & Deterministic Waits

---

## 1. Root Causes

1. `frontend/playwright.config.js` lacked `webServer` management, `workers: 1`, and `fullyParallel: false`, relying on manually started servers on ports `5173`/`5000` (pointing at the development `MONGO_URI`).
2. `frontend/e2e/storefront-and-admin.spec.js` contained hardcoded placeholder admin credentials (`admin@example.com` / `Admin@123456`) and fragile `waitUntil: "networkidle"` / `waitForTimeout` sleeps.

---

## 2. Files Created & Modified

- **Created:**
  - `Backend/scripts/startE2eServer.js`
  - `PHASE_5_3A_E2E_HARNESS_REMEDIATION_REPORT.md`
- **Modified:**
  - `Backend/package.json` (added `"test:e2e-server": "node ./scripts/startE2eServer.js"`)
  - `frontend/playwright.config.js`
  - `frontend/e2e/storefront-and-admin.spec.js`

---

## 3. Test Database Isolation Design (`Backend/scripts/startE2eServer.js`)

- Loads `Backend/.env` and **fails fast** (`process.exit(1)`) if `TEST_MONGO_URI` is missing or equal to `MONGO_URI` (preventing any silent fallback to the development database).
- Overrides `process.env.MONGO_URI = testUri`, `NODE_ENV = "test"`, `PORT = process.env.E2E_BACKEND_PORT || "5055"`, `CORS_ORIGINS = "http://localhost:5174"`, and `FRONTEND_URL = "http://localhost:5174"` before starting `server.js`.
- Seeds minimal idempotent E2E fixtures (`StoreSettings`, 1 active `Category`/`Product` only when `Product.countDocuments({ isActive: true }) === 0`, and optional `E2E_ADMIN_EMAIL`/`E2E_ADMIN_PASSWORD` user in `TEST_MONGO_URI`). Never drops or modifies development `MONGO_URI`.

---

## 4. Playwright Configuration & Env Requirements

- **`frontend/playwright.config.js`:**
  - `workers: 1`, `fullyParallel: false`, `timeout: 60_000`, `retries: 0`, `baseURL: "http://localhost:5174"`, Chromium, `screenshot: "only-on-failure"`, `trace: "retain-on-failure"`.
  - `webServer` launches:
    1. `npm run test:e2e-server` in `../Backend` (waits for `http://127.0.0.1:5055/health`, `timeout: 90_000`, `reuseExistingServer: false`).
    2. `npx vite --port 5174 --strictPort --bypass-lock` in `.` with `VITE_API_URL=http://localhost:5055/api` (`timeout: 90_000`, `reuseExistingServer: false`).
- **Required Env Vars:**
  - `TEST_MONGO_URI` in `Backend/.env` (must differ from `MONGO_URI`).
  - `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD` (optional for public tests; required to run the live admin 12-route test, which skips cleanly if unset).
- **Synchronization Cleanup (`storefront-and-admin.spec.js`):**
  - Replaced `waitUntil: "networkidle"` and `waitForTimeout(...)` calls with `waitUntil: "domcontentloaded"` + visible heading/body text assertions.

---

## 5. Exact Test Commands & Results

1. **Backend Integration Suite (`Set-Location e:\fragrance-store\Backend; npm test`):**
   - **27 passed, 0 failed, 0 skipped** across **16 suites** (`29.39s`).
2. **Frontend Vitest, ESLint & Build (`Set-Location e:\fragrance-store\frontend; npm test; npm run lint; $env:VITE_API_URL="https://api.example.com/api"; npx vite build`):**
   - **Vitest:** **11 test files passed, 22/22 tests passed**.
   - **ESLint:** **Passed** (`0` errors, `0` warnings).
   - **Vite Production Build:** **Succeeded in `8.65s`**.
3. **Isolated Playwright E2E Suite (`Set-Location e:\fragrance-store\frontend; $env:E2E_ADMIN_EMAIL="e2e-admin@aurelia-test.invalid"; $env:E2E_ADMIN_PASSWORD="E2eAdminPass#2026"; npx playwright test --reporter=list`):**
   - **9 passed, 3 failed** (`3.5m`) against isolated `TEST_MONGO_URI` (`5055`) + Vite (`5174`).
   - **Passed (9):** `product browsing and product details page load with variant selection`, `handles 429 rate-limit response gracefully`, `admin can sign in and load all admin routes without runtime or 5xx errors` (live against `TEST_MONGO_URI`), and all **6** responsive viewport tests (`360px`–`1440px`).
   - **Pre-existing Spec Failures (3 — out of scope for Phase 5.3A, deferred to Group B/C):**
     1. `all public routes load...`: `404` console error on `/` (unseeded `SiteContent`/fallback asset or `/favicon.ico` against fresh `TEST_MONGO_URI`).
     2. `customer signup/login UI, cart add/quantity, and COD checkout flow`: existing spec intercepts `**/api/orders/my**` whereas `OrdersPage.jsx` fetches `/api/orders`.
     3. `admin product CRUD... (mocked admin APIs)`: existing mocked route setup did not match `"Royal Oud"` on `/admin/products` against port `5055`.

---

## 6. Confirmations & Remaining Limitations

- **Groups 1 & 2 (Phase 5.2B) Intact:** Both `authSync.test.jsx` (`REL-FE-02`) and `apiTimeout.test.jsx` + `integration.test.js` graceful shutdown (`REL-FE-01`, `REL-BE-01`) continue passing.
- **No Group B/C journey tests added**, no development DB used, no deployment, no Git staging or commits performed.
