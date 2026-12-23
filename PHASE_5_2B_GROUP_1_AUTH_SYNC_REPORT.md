# Phase 5.2B — Group 1: Authentication State Synchronization Report (`REL-FE-02`)

**Project:** Aurelia — Maison de Parfum  
**Date:** 2026-12-23  
**Finding Addressed:** `REL-FE-02 — Axios 401 interceptor clears localStorage without notifying AuthContext`

---

## 1. Root Cause

In `frontend/src/api/api.js`, the Axios response interceptor cleared `localStorage.removeItem("token")` on `401` responses with `TOKEN_INVALIDATED`, `INVALID_TOKEN`, or `UNAUTHORIZED`, but did not notify `AuthContext`. Consequently, React `user` and `token` state remained populated on pages that did not re-trigger `CartContext`/`WishlistContext` hydration, leaving the UI appearing authenticated until manual reload.

---

## 2. Files Modified & Created

- **Modified:**
  - `frontend/src/api/api.js`
  - `frontend/src/context/AuthContext.jsx`
- **Created:**
  - `frontend/src/test/authSync.test.jsx`
  - `PHASE_5_2B_GROUP_1_AUTH_SYNC_REPORT.md`

---

## 3. Implementation Details

1. **`frontend/src/api/api.js`:**
   - Preserved `401` matching for `["TOKEN_INVALIDATED", "INVALID_TOKEN", "UNAUTHORIZED"]` (ignoring non-invalidation `401`s such as `INVALID_CREDENTIALS`).
   - Added a `hadToken` guard (`Boolean(localStorage.getItem("token"))`) before `localStorage.removeItem("token")` so concurrent `401` responses dispatch `window.dispatchEvent(new CustomEvent("aurelia:auth-expired"))` only once, preventing duplicate events or loops.
2. **`frontend/src/context/AuthContext.jsx`:**
   - Added a `useEffect` listener for `aurelia:auth-expired` that removes `"token"` from `localStorage` and resets `token` (`null`), `user` (`null`), and `loading` (`false`) without issuing a follow-up `/auth/logout` request.
   - Because `CartContext` and `WishlistContext` depend on `user` via `useEffect`, clearing `user` immediately resets `items = []`, `subtotal = 0`, and `products = []`, preventing cart/wishlist leakage across sessions without a page refresh.

---

## 4. Tests Added & Exact Results

- **Added (`frontend/src/test/authSync.test.jsx`):**
  - Uses the real `API` Axios interceptor, `AuthProvider`, `CartProvider`, and `WishlistProvider` with mocked `API.defaults.adapter`.
  - Verified `401 INVALID_CREDENTIALS` does not clear an active session or emit `aurelia:auth-expired`.
  - Verified two concurrent `401 TOKEN_INVALIDATED` responses emit `aurelia:auth-expired` exactly **once**, clear `localStorage` `"token"`, reset `AuthContext` `user` and `token` to `null`, clear `CartContext` and `WishlistContext` counts to `0`, and update rendered UI immediately without a reload.
- **Frontend Unit/Component Suite (`npm test`):** **9 test files passed, 18/18 tests passed** (`18.46s`).
- **Frontend ESLint (`npm run lint`):** **Passed** (`0` errors, `0` warnings).
- **Frontend Production Build (`$env:VITE_API_URL="https://api.example.com/api"; npx vite build`):** **Succeeded in `12.72s`**.

---

## 5. Remaining Limitations & Scope

- No other Phase 5.2B findings (`REL-FE-01`, `REL-BE-01`, `REL-BE-02`, `REL-FE-03`) were modified.
- No deployment, Git staging, or commits were performed.
