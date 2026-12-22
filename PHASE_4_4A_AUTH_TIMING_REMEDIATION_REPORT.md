# Phase 4.4A — Targeted Login Timing Security Fix Report

**Project:** Aurelia — Maison de Parfum  
**Date:** 2026-12-22  
**Finding:** `SEC-AUTH-02` (Nonexistent-Account Login Timing Side-Channel)

---

## 1. Summary & Implementation

- **Root Cause:** `login` in `Backend/Controllers/authController.js` returned `401 INVALID_CREDENTIALS` immediately when `!user` without executing `bcrypt.compare(...)`.
- **Fix Applied (`Backend/Controllers/authController.js`):**
  - Added a module-level constant `DUMMY_BCRYPT_HASH` using the same `bcryptjs` algorithm and cost factor (`10`) as `signup` and `changePassword` (never regenerated per request).
  - Updated `login` to execute `await bcrypt.compare(String(password), user ? user.password : DUMMY_BCRYPT_HASH)` unconditionally before checking `!user || !isPasswordCorrect || !user.isActive`.
  - Maintained identical external responses (`401 INVALID_CREDENTIALS`, `"Invalid email or password"`) and guaranteed no JWT is issued for nonexistent emails, wrong passwords, or deactivated accounts.
  - Preserved all existing login, `tokenVersion`, Group 1, Group 2, and Group 3 implementations.

---

## 2. Files Modified & Created

- **Modified:**
  - `Backend/Controllers/authController.js`
  - `Backend/tests/integration.test.js`
- **Created:**
  - `PHASE_4_4A_AUTH_TIMING_REMEDIATION_REPORT.md`

---

## 3. Regression Tests & Exact Results

- **Added Suite (`Backend/tests/integration.test.js` — `Phase 4.4A — Login Timing Security Fix (SEC-AUTH-02)`):**
  - Verified valid active account returns `200` with a JWT.
  - Verified incorrect password returns `401 INVALID_CREDENTIALS` without a JWT.
  - Verified nonexistent email executes `bcrypt.compare` (`compareCalls === 1`) and returns `401 INVALID_CREDENTIALS` without a JWT.
  - Verified deactivated account (with correct password) returns `401 INVALID_CREDENTIALS` without a JWT, with identical `errorCode` and `message` to nonexistent-email and wrong-password responses.
- **Command Executed:** `Set-Location e:\fragrance-store\Backend; npm test` (`node --test tests/integration.test.js` against `TEST_MONGO_URI`)
- **Result:** **20 passed, 0 failed, 0 skipped** across **11 suites** (`17.01s`).
