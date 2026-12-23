# Phase 5.2B — Production Error Handling & API Reliability Audit (Read-Only)

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Date:** 2026-12-23  
**Mode:** Read-Only Audit (No Source Code Modified)

---

## 1. Executive Summary

Aurelia's backend error handling, Razorpay/COD checkout idempotency, and authentication guards are **well-structured**: Express 5 forwards rejected async promises to `errorMiddleware`, Mongoose validation/cast/duplicate-key/JWT errors are normalized into `{ success: false, message, errorCode }`, background workers use lease fencing and backoff without crashing on transient errors, and `Order` checkout prevents duplicate pending orders via canonical snapshots.

However, the audit identified **3 Medium** and **3 Low** reliability findings that can cause hung spinners, stale frontend auth state on mid-session `401` expiry, or ungraceful process termination if left unaddressed.

---

## 2. Files Inspected

- **Backend:** `Backend/server.js`, `Backend/config/db.js`, `Backend/Middleware/errorMiddleware.js`, `Backend/Middleware/authmiddleware.js`, `Backend/Middleware/adminMiddleware.js`, `Backend/utils/apiResponse.js`, `Backend/workers/backgroundWorkers.js`, `Backend/Controllers/orderController.js`, `Backend/Controllers/paymentController.js`, `Backend/services/refundService.js`
- **Frontend:** `frontend/src/api/api.js`, `frontend/src/context/AuthContext.jsx`, `frontend/src/context/CartContext.jsx`, `frontend/src/context/WishlistContext.jsx`, `frontend/src/components/ErrorBoundary.jsx`, `frontend/src/pages/CheckoutPage.jsx`, `frontend/src/pages/admin/AdminOrdersPage.jsx`, `frontend/src/pages/admin/AdminProductsPage.jsx`, `frontend/src/pages/admin/AdminDashboardPage.jsx`

---

## 3. Detailed Findings

### REL-FE-01 — Axios Client Has No Request Timeout
- **Status:** **WARNING** | **Severity:** Medium
- **Affected File & Function:** `frontend/src/api/api.js` (`axios.create`, lines 3–8)
- **Evidence:** `axios.create({ baseURL: ..., headers: { "Content-Type": "application/json" } })` omits `timeout`.
- **Actual Behavior:** If a backend request hangs or a TCP socket stalls, Axios waits indefinitely, leaving UI loading spinners or `placingOrder` disabled until the browser times out.
- **Expected Behavior:** A bounded timeout (e.g., `timeout: 20000` ms) so stalled requests fail cleanly and reset loading state.
- **Recommended Remediation:** Set `timeout: 20000` (with higher per-request override only if needed) on `API` in `frontend/src/api/api.js`.

### REL-FE-02 — `api.js` 401 Interceptor Clears `localStorage` Without Notifying `AuthContext`
- **Status:** **FAIL** | **Severity:** Medium
- **Affected File & Function:** `frontend/src/api/api.js` (response interceptor, lines 20–24) & `frontend/src/context/AuthContext.jsx`
- **Evidence:** On `401` with `TOKEN_INVALIDATED` / `INVALID_TOKEN` / `UNAUTHORIZED`, `api.js` runs `localStorage.removeItem("token")` directly without clearing `AuthContext`'s React `user`/`token` state.
- **Reproduction:** Log in, invalidate `tokenVersion` on the server (e.g. password reset or logout in another tab), then submit a request on a page that does not call `CartContext`/`WishlistContext` `refreshCart`/`refreshWishlist`.
- **Actual Behavior:** `localStorage` token is deleted, but React UI continues rendering the user as signed in until page reload.
- **Expected Behavior:** Dispatch a custom `window` event (e.g. `aurelia:auth-expired`) in `api.js` and subscribe in `AuthContext` to clear `token` and `user` immediately.
- **Recommended Remediation:** Emit and listen for `aurelia:auth-expired` between `api.js` and `AuthContext.jsx`.

### REL-BE-01 — No Graceful Shutdown or `unhandledRejection` / `uncaughtException` Handlers
- **Status:** **WARNING** | **Severity:** Medium
- **Affected File & Function:** `Backend/server.js` (`startServer`, lines 138–154)
- **Evidence:** `server.js` has no `process.on("SIGTERM")`, `process.on("SIGINT")`, `process.on("unhandledRejection")`, or `server.close()` handler.
- **Actual Behavior:** On container/PaaS redeploys (`SIGTERM`) or unexpected unhandled promise rejections, the Node process may terminate abruptly mid-request without closing HTTP/MongoDB connections.
- **Expected Behavior:** Graceful `SIGTERM`/`SIGINT` shutdown closing the HTTP server and Mongoose connection cleanly.
- **Recommended Remediation:** Register `SIGTERM`/`SIGINT` and `unhandledRejection` handlers in `Backend/server.js`.

### REL-FE-03 — `CheckoutPage.jsx` Silently Swallows Saved-Address Save Failure
- **Status:** **WARNING** | **Severity:** Low
- **Affected File & Function:** `frontend/src/pages/CheckoutPage.jsx` (`resolveShippingAddress`, line 245)
- **Evidence:** `await API.post("/users/addresses", payload).catch(() => {});`
- **Actual Behavior:** If saving the new address to profile fails (while checkout proceeds), the user receives no feedback that the address was not saved to their profile.
- **Expected Behavior:** Checkout still proceeds, or a non-blocking notice informs the user if profile address saving failed.
- **Recommended Remediation:** Log/surface a non-blocking warning toast if `saveNewAddress` fails.

### REL-BE-02 — `backgroundWorkers.js` Intervals Continue Polling During MongoDB Outages
- **Status:** **WARNING** | **Severity:** Low
- **Affected File & Function:** `Backend/workers/backgroundWorkers.js` (`startBackgroundWorkers`, lines 234–250)
- **Evidence:** `runWebhookWorker`, `runExpiryJob`, and `runRefundRecoveryJob` catch errors safely (`catch(() => {})` on timer calls), but do not short-circuit early when `mongoose.connection.readyState !== 1`.
- **Actual Behavior:** Safe (does not crash the process), but emits periodic Mongoose buffering/timeout warnings during prolonged DB outages.
- **Expected Behavior:** Early-return `if (mongoose.connection.readyState !== 1) return;` in each worker loop.
- **Recommended Remediation:** Add a `readyState !== 1` guard at the start of each worker function.

### REL-BE-03 — `CheckoutPage.jsx` `AdminProductsPage.jsx` Silently Ignores Category Filter Fetch Errors
- **Status:** **WARNING** | **Severity:** Low
- **Affected File & Function:** `frontend/src/pages/admin/AdminProductsPage.jsx` (line 46)
- **Evidence:** `API.get("/admin/categories").then(...).catch(() => {});`
- **Actual Behavior:** Primary product list errors are properly displayed (`setError`), while category dropdown fetch failure fails silently.
- **Expected Behavior:** Show an error/retry or fallback indicator if category filter options fail to load.
- **Recommended Remediation:** Surface a minor non-blocking warning if `/admin/categories` fails.

---

## 4. Passed Reliability & Security Checks

- **Backend Global Error Handling (`PASS`):** `errorMiddleware.js` handles operational `AppError`, malformed JSON (`400 INVALID_JSON`), Mongoose `ValidationError` (`400`), `CastError` (`400 INVALID_ID`), duplicate key `11000` (`409`), and JWT errors (`401`) without exposing stack traces.
- **Auth & Authorization (`PASS`):** Missing/invalid/expired/logged-out JWTs and deactivated accounts return `401`/`403`; admin RBAC and order/review ownership checks are enforced server-side.
- **Database Startup & `/health` (`PASS`):** `startServer()` refuses to listen if `connectDB()` fails (`process.exit(1)`), and `GET /health` returns `503` when `readyState !== 1` without leaking DB URIs.
- **Payment & Checkout Reliability (`PASS`):** Server-side canonical snapshot reuse prevents duplicate active pending orders; Razorpay order creation uses atomic `Creating`/`creationAttemptId` fencing; checkout & webhook HMACs use `timingSafeEqual`; stock/coupon reservations are restored transactionally on cancellation/expiry.
- **Logging & Sensitive Data (`PASS`):** Backend logs only `orderId`, `anomalyId`, and `err.message`; no JWTs, passwords, MongoDB URIs, Razorpay secrets, or `razorpaySignature` are logged or returned.

---

## 5. Automated Test Results

### Executed & Passed
- **Backend Integration Suite (`Set-Location e:\fragrance-store\Backend; npm test` against `TEST_MONGO_URI`):**
  - **23 passed, 0 failed, 0 skipped** across **14 suites** (`16.36s`).
- **Frontend Unit/Component Tests (`Set-Location e:\fragrance-store\frontend; npm test`):**
  - **8 test files passed, 17/17 tests passed** (`19.80s`).
- **Frontend ESLint (`npm run lint`):** **Passed** (`0` errors, `0` warnings).

### Not Executed / Blocked by External Services
- **Live Razorpay Checkout/Webhook/Refund:** **NOT TESTED / BLOCKED** (prohibited by audit rules against live financial services).
- **Live Cloudinary >5 MB Rejection:** **NOT TESTED** (external provider test).
- **Playwright E2E Suite:** **NOT TESTED** in Phase 5.2B (last run in Phase 3.1).

---

## 6. Recommended Remediation Order

1. **`REL-FE-02` (`frontend/src/api/api.js` + `AuthContext.jsx`):** Sync `401` token-expiry/invalidation events to React auth state immediately.
2. **`REL-FE-01` (`frontend/src/api/api.js`):** Add a bounded Axios `timeout` (e.g., `20000` ms).
3. **`REL-BE-01` (`Backend/server.js`):** Add graceful `SIGTERM`/`SIGINT` and `unhandledRejection` handlers.
4. **`REL-BE-02` (`Backend/workers/backgroundWorkers.js`):** Skip worker ticks when `mongoose.connection.readyState !== 1`.
5. **`REL-FE-03` (`CheckoutPage.jsx`, `AdminProductsPage.jsx`):** Surface non-blocking warnings for secondary save/filter failures.
