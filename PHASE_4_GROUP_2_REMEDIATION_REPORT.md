# Phase 4.2 — Security Remediation Report: Group 2

**Project:** Aurelia — Maison de Parfum  
**Date:** 2026-12-22  
**Scope:** Group 2 Findings (`SEC-PAY-01`, `SEC-AUTH-01`, `SEC-AUTH-02`, `SEC-AUTH-03`)

---

## 1. Findings Addressed

- **SEC-PAY-01:** Sensitive payment fields (`paymentDetails.razorpaySignature`, `paymentDetails.creationAttemptId`) exposed in customer order responses.
- **SEC-AUTH-01:** Missing server-side JWT logout endpoint (`POST /api/auth/logout`).
- **SEC-AUTH-02:** Deactivated-account enumeration on `POST /api/auth/login` (`403` returned before password check).
- **SEC-AUTH-03:** `User.password` field not excluded by default (`select: false` missing on schema).

---

## 2. Files Created & Modified

- **Created:**
  - `PHASE_4_GROUP_2_REMEDIATION_REPORT.md`
- **Modified:**
  - `Backend/Models/order.js`
  - `Backend/Models/user.js`
  - `Backend/Controllers/authController.js`
  - `Backend/routes/authRoutes.js`
  - `frontend/src/context/AuthContext.jsx`
  - `Backend/tests/integration.test.js`
  - `frontend/src/test/contexts.test.jsx`

---

## 3. Exact Implementation Details

1. **SEC-PAY-01 (`Backend/Models/order.js`):**
   - Added `select: false` to `paymentDetails.razorpaySignature` and `paymentDetails.creationAttemptId`.
   - Verified all backend references: `paymentService.js` only writes `razorpaySignature` via `$set`, and `paymentController.js` only writes and filters `creationAttemptId` inside `findOneAndUpdate` (which does not require projection). Stored database values remain intact.
2. **SEC-AUTH-01 (`Backend/Controllers/authController.js`, `Backend/routes/authRoutes.js`, `frontend/src/context/AuthContext.jsx`):**
   - Added `logout` controller and `POST /api/auth/logout` protected by `authMiddleware`, atomically incrementing `tokenVersion` (`$inc: { tokenVersion: 1 }`) for `req.userId` only.
   - **tokenVersion Behavior Note:** Incrementing `tokenVersion` invalidates **all** previously issued JWTs for that user across all sessions/devices, not only the current browser tab.
   - Updated `AuthContext.jsx` `logout()` to call `POST /api/auth/logout` on a best-effort basis while `localStorage` token and React auth state are always cleared inside `finally`.
3. **SEC-AUTH-02 (`Backend/Controllers/authController.js`):**
   - Updated `login` to run `bcrypt.compare` before checking `user.isActive`, and return a uniform `401 INVALID_CREDENTIALS` (`"Invalid email or password"`) when `!isPasswordCorrect || !user.isActive`.
4. **SEC-AUTH-03 (`Backend/Models/user.js`, `Backend/Controllers/authController.js`):**
   - Added `select: false` to `userSchema.password`.
   - Verified all backend `.password` reads (`login` now uses `.select("+password -resetPasswordToken -resetPasswordExpires")`; `changePassword` uses `.select("+password tokenVersion isActive")`).

---

## 4. API Behavior Changes

- **New Endpoint:** `POST /api/auth/logout` (requires `Bearer` token; returns `200 { success: true, message: "Logged out successfully", data: null }`; returns `401` if unauthenticated).
- **Updated `POST /api/auth/login`:** Deactivated accounts now return `401 INVALID_CREDENTIALS` (`"Invalid email or password"`) after `bcrypt.compare` rather than `403 ACCOUNT_DISABLED`.
- **Updated `GET /api/orders` & `GET /api/orders/:orderNumber`:** `paymentDetails.razorpaySignature` and `paymentDetails.creationAttemptId` are omitted from responses.

---

## 5. Tests Added & Updated

- **Backend (`Backend/tests/integration.test.js`):**
  - `SEC-PAY-01`: Verified customer `GET /api/orders` and `GET /api/orders/:orderNumber` omit `razorpaySignature` and `creationAttemptId`, while MongoDB still retains both fields when explicitly selected.
  - `SEC-AUTH-01`: Verified unauthenticated `POST /api/auth/logout` returns `401`, authenticated logout returns `200`, the revoked token returns `401` on `GET /api/auth/profile`, and another user's token remains `200`.
  - `SEC-AUTH-02 & SEC-AUTH-03`: Verified `User.findById` and `GET /api/auth/profile` omit `password`, `change-password` still succeeds, and `login` returns identical `401 INVALID_CREDENTIALS` for deactivated and nonexistent accounts.
- **Frontend (`frontend/src/test/contexts.test.jsx`):**
  - Verified `logout()` calls `POST /auth/logout` and clears auth state, cart, wishlist, and `localStorage` token.
  - Added test confirming `logout()` still clears React auth state and `localStorage` token when `POST /auth/logout` fails.

---

## 6. Exact Test Commands & Results

- `Backend` — `npm test` (`node --test tests/integration.test.js` against `TEST_MONGO_URI`):
  - **17 passed, 0 failed, 0 skipped** across **9 suites** (`18.45s`).
- `frontend` — `npm test` (`vitest run`):
  - **7 test files passed, 15/15 tests passed** (`16.32s`).
- `frontend` — `npm run lint` (`eslint .`) & `npm run build` (`vite build`):
  - **Passed** (0 ESLint errors/warnings; Vite production build succeeded).

---

## 7. Failed, Skipped, or Unexecuted Tests

- **None** (`0` failed, `0` skipped in Backend integration suite and Vitest suite). Note: Playwright E2E tests were not re-run in Group 2 (last verified in Phase 3.1).

---

## 8. Remaining Limitations & Risks

- **Group 3 (`SEC-RATE-01`, `SEC-UPLOAD-01`)** remains unimplemented and pending your approval.
- Client-side `logout()` relies on best-effort network delivery; if offline, the local token is removed immediately while server-side `tokenVersion` remains unchanged until token expiry (`1d`) or password reset.

---

## 9. Scope & Regression Confirmations

- **Group 1 Intact:** `SEC-HTTP-01` (`helmet`) and `SEC-VAL-01` (`sanitizeMiddleware`) remain mounted and passed all regression assertions in `integration.test.js`.
- **Group 3 Untouched:** No changes were made to rate-limiters (`productRoutes.js`, `storefrontRoutes.js`) or Cloudinary upload signatures (`SEC-UPLOAD-01`).
