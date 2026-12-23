# Phase 5.2B — Group 2: API Timeout & Graceful Backend Shutdown Report

**Project:** Aurelia — Maison de Parfum  
**Date:** 2026-12-23  
**Findings Addressed:**
- `REL-FE-01` — Axios Client Has No Request Timeout
- `REL-BE-01` — No Graceful Shutdown Handling

---

## 1. Root Causes

1. **`REL-FE-01` (`frontend/src/api/api.js`):** `axios.create(...)` omitted a `timeout` configuration, allowing stalled network requests to hang indefinitely without resetting UI loading states.
2. **`REL-BE-01` (`Backend/server.js`, `Backend/workers/backgroundWorkers.js`):** `server.js` lacked `SIGTERM`, `SIGINT`, `unhandledRejection`, and `uncaughtException` handlers, and `backgroundWorkers.js` did not export a `stopBackgroundWorkers()` function to clear scheduled intervals or prevent new jobs during shutdown.

---

## 2. Files Changed & Created

- **Modified:**
  - `frontend/src/api/api.js`
  - `Backend/workers/backgroundWorkers.js`
  - `Backend/server.js`
  - `Backend/tests/integration.test.js`
- **Created:**
  - `frontend/src/test/apiTimeout.test.jsx`
  - `PHASE_5_2B_GROUP_2_TIMEOUT_SHUTDOWN_REPORT.md`

---

## 3. Implementation Details

### `REL-FE-01` (`frontend/src/api/api.js`)
- Set `timeout: 20000` (20 seconds) and `timeoutErrorMessage: "Request timed out. Please check your connection and try again."` on the shared Axios instance (`API`), while still allowing per-request `timeout` overrides where needed.
- Preserved Group 1's `401` `aurelia:auth-expired` interceptor behavior untouched.
- Normalized `ECONNABORTED`/timeout errors (when no backend `response.data.message` exists) to `"Request timed out. Please check your connection and try again."` without adding automatic retries for payment or checkout endpoints.

### `REL-BE-01` (`Backend/workers/backgroundWorkers.js`, `Backend/server.js`)
- Added `stopBackgroundWorkers()` and an `isStopped` guard to `runExpiryJob()`, `runWebhookWorker()`, and `runRefundRecoveryJob()` so intervals are cleared and no new jobs start once shutdown begins.
- Added `createGracefulShutdown({ server, mongooseInstance, stopWorkers, exit, logger, graceMs })` in `Backend/server.js`:
  - Deduplicates repeated signals (`shuttingDown` + shared `shutdownPromise`).
  - Stops background workers, sets an `.unref()` safety force-exit timer (`graceMs = 10000`), closes the HTTP server (`server.close` lets active requests finish), and closes the Mongoose connection (`mongoose.connection.close(false)`).
  - Logs safe error messages (no secrets) and exits `1` if shutdown encounters an error.
- Registered `SIGTERM`, `SIGINT`, `unhandledRejection`, and `uncaughtException` handlers once (`processHandlersRegistered` guard) inside `startServer()`, preserving `validateProductionEnv()` and `connectDB()` startup ordering.

---

## 4. Exact Test Results

- **Backend Integration Suite (`Set-Location e:\fragrance-store\Backend; npm test` against `TEST_MONGO_URI`):**
  - **26 passed, 0 failed, 0 skipped** across **15 suites** (`23.36s`).
  - Covers `SIGTERM`/`SIGINT` graceful shutdown, repeated-signal deduplication, shutdown error handling (`exit(1)`), and `startBackgroundWorkers()`/`stopBackgroundWorkers()` timer lifecycle (using controlled mocks for `server.close`, `mongoose.connection.close`, and `process.exit`).
- **Frontend Unit/Component Tests (`Set-Location e:\fragrance-store\frontend; npm test`):**
  - **10 test files passed, 20/20 tests passed** (includes `apiTimeout.test.jsx` verifying 20s timeout, normal responses, HTTP 400 error preservation, `CheckoutPage` loading-state reset after timeout, and single `/orders/checkout` call with zero retries).
- **Frontend ESLint (`npm run lint`):** **Passed** (`0` errors, `0` warnings).
- **Frontend Production Build (`$env:VITE_API_URL="https://api.example.com/api"; npx vite build`):** **Succeeded in `13.91s`**.

---

## 5. Remaining Risks & Scope

- Live OS-level `SIGTERM` against a running production container and `graceMs` forced-exit timeout under real hung TCP keep-alive sockets were verified via unit mocks rather than killing the live dev server.
- Group 1 (`REL-FE-02`) remains intact and passing; Group 3 findings (`REL-BE-02`, `REL-FE-03`) were not modified.
- No deployment, Git staging, or commits were performed.
