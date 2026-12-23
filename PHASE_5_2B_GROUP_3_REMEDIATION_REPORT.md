# Phase 5.2B — Group 3: Worker & Frontend Error Handling Remediation Report

**Project:** Aurelia — Maison de Parfum  
**Date:** 2026-12-23  
**Findings Addressed:**
- `REL-BE-02` — Background workers continue polling during MongoDB outages
- `REL-FE-03` — Checkout silently ignores saved-address failures
- `REL-BE-03` — Admin category filter silently ignores fetch failures

---

## 1. Root Causes

1. **`REL-BE-02` (`Backend/workers/backgroundWorkers.js`):** `runExpiryJob`, `runWebhookWorker`, and `runRefundRecoveryJob` did not check `mongoose.connection.readyState === 1` before issuing Mongoose queries.
2. **`REL-FE-03` (`frontend/src/pages/CheckoutPage.jsx`):** `API.post("/users/addresses", payload).catch(() => {})` silently discarded profile address persistence errors without informing the customer.
3. **`REL-BE-03` (`frontend/src/pages/admin/AdminProductsPage.jsx`):** `API.get("/admin/categories").then(...).catch(() => {})` silently discarded category dropdown fetch errors with no warning or retry control.

---

## 2. Files Changed & Created

- **Modified:**
  - `Backend/workers/backgroundWorkers.js`
  - `Backend/tests/integration.test.js`
  - `frontend/src/pages/CheckoutPage.jsx`
  - `frontend/src/pages/admin/AdminProductsPage.jsx`
  - `frontend/src/test/CheckoutPage.test.jsx`
- **Created:**
  - `frontend/src/test/AdminProductsPage.test.jsx`
  - `PHASE_5_2B_GROUP_3_REMEDIATION_REPORT.md`

---

## 3. Implementation Details

### `REL-BE-02` (`Backend/workers/backgroundWorkers.js`)
- Imported `mongoose` and added `isDatabaseReady = () => mongoose.connection.readyState === 1`.
- Guarded `runExpiryJob()`, `runWebhookWorker()`, and `runRefundRecoveryJob()` with `if (isStopped || !isDatabaseReady() || is...Running) return;`.
- Preserved lease fencing (`processingAttemptId`), retry/backoff (`WEBHOOK_BACKOFF_MS`), non-overlapping execution flags, and `stopBackgroundWorkers()` from Group 2.

### `REL-FE-03` (`frontend/src/pages/CheckoutPage.jsx`)
- Added `addressSaveWarning` state, cleared on each `handlePlaceOrder` attempt.
- Wrapped `API.post("/users/addresses", payload)` in `try/catch`: on failure, sets a non-blocking warning (`"Your order is proceeding, but we could not save this address to your profile."`) rendered with `role="status"`, while still returning the validated `payload` so checkout proceeds without clearing form inputs or creating duplicate orders.

### `REL-BE-03` (`frontend/src/pages/admin/AdminProductsPage.jsx`)
- Extracted `fetchCategories` (`useCallback`) with `categoryWarning` and `retryingCategories` states.
- When `/admin/categories` fails, displays a non-blocking `role="status"` warning banner with a `"Retry Categories"` button that re-fetches categories and clears the warning on success, without affecting `products` or `error` state.

---

## 4. Tests Added & Exact Results

- **Backend (`Backend/tests/integration.test.js` — `Phase 5.2B Group 3`):**
  - Verified workers skip DB queries (`Order.find` / `WebhookEvent.updateMany` calls `=== 0`) when `mongoose.connection.readyState === 0`.
  - Verified workers resume on reconnect, prevent overlapping concurrent `runExpiryJob()` executions (`1` call across `Promise.all([runExpiryJob(), runExpiryJob()])`), and respect `stopBackgroundWorkers()`.
  - **Command (`npm test` against `TEST_MONGO_URI`):** **27 passed, 0 failed, 0 skipped** across **16 suites** (`18.04s`).
- **Frontend (`CheckoutPage.test.jsx` & `AdminProductsPage.test.jsx`):**
  - Verified `CheckoutPage` displays `addressSaveWarning` on `/users/addresses` failure and still submits `/orders/checkout`.
  - Verified `AdminProductsPage` displays `categoryWarning`, keeps `"Royal Oud"` visible in the product table, and clears the warning + populates `"Eau de Parfum"` after clicking `"Retry Categories"`.
  - **Command (`npm test`):** **11 test files passed, 22/22 tests passed** (`59.42s`).
- **Frontend ESLint (`npm run lint`):** **Passed** (`0` errors, `0` warnings).
- **Frontend Production Build (`$env:VITE_API_URL="https://api.example.com/api"; npx vite build`):** **Succeeded in `12.58s`**.

---

## 5. Remaining Risks & Confirmations

- For instant-redirect COD orders where `POST /orders/checkout` succeeds immediately after `POST /users/addresses` fails, `CheckoutPage` navigates to `/orders?placed=...` right after setting `addressSaveWarning`; Razorpay orders remain on `/checkout` while the modal opens.
- **Groups 1 & 2 Intact:** `aurelia:auth-expired` (`authSync.test.jsx`), Axios 20s timeout (`apiTimeout.test.jsx`), and `createGracefulShutdown` + `stopBackgroundWorkers()` (`integration.test.js`) all continue passing.
- No deployment, Git staging, or commits were performed.
