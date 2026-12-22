# Phase 4.3 — Security Remediation Report: Group 3

**Project:** Aurelia — Maison de Parfum  
**Date:** 2026-12-22  
**Scope:** Group 3 Findings (`SEC-RATE-01`, `SEC-UPLOAD-01`) + `SEC-AUTH-02` Timing Inspection

---

## 1. Findings Addressed

- **SEC-RATE-01:** Missing `publicFormLimiter` on `POST /api/products/:productId/notify` and `POST /api/newsletter/unsubscribe`.
- **SEC-UPLOAD-01:** Cloudinary signed-upload configuration support for `CLOUDINARY_UPLOAD_PRESET` across admin and customer review upload flows.

---

## 2. Files Created & Modified

- **Created:**
  - `frontend/src/test/cloudinaryUpload.test.js`
  - `PHASE_4_GROUP_3_REMEDIATION_REPORT.md`
- **Modified:**
  - `Backend/routes/productRoutes.js`
  - `Backend/routes/storefrontRoutes.js`
  - `Backend/Controllers/productController.js`
  - `Backend/Controllers/reviewController.js`
  - `Backend/.env.example`
  - `Backend/tests/integration.test.js`
  - `frontend/src/utils/cloudinaryUpload.js`

---

## 3. Exact Implementation Details

### SEC-RATE-01 (`Backend/routes/productRoutes.js`, `Backend/routes/storefrontRoutes.js`)
- Inspected `frontend/src/pages/NewsletterUnsubscribePage.jsx`: email unsubscribe links open the React route `/newsletter/unsubscribe?token=...` and submit `POST /api/newsletter/unsubscribe` with `{ token }` (no `GET /api/newsletter/unsubscribe` endpoint exists).
- Applied `publicFormLimiter` (`5 requests / 15 minutes` per IP, `429 RATE_LIMIT_EXCEEDED`) to:
  - `POST /api/products/:productId/notify`
  - `POST /api/newsletter/unsubscribe`
- Legitimate single-click unsubscribe and stock-alert requests continue working normally within the rate window.

### SEC-UPLOAD-01 (`Backend/Controllers/productController.js`, `Backend/Controllers/reviewController.js`, `frontend/src/utils/cloudinaryUpload.js`, `Backend/.env.example`)
- Updated `getUploadSignature` (`POST /api/admin/uploads/signature`) and `getReviewUploadSignature` (`POST /api/reviews/upload-signature`) to read `process.env.CLOUDINARY_UPLOAD_PRESET`. When configured, `upload_preset` is included in `paramsToSign` (signed by `cloudinary.utils.api_sign_request`) and `uploadPreset` is returned in `data` (never exposing `CLOUDINARY_API_SECRET`).
- Updated `frontend/src/utils/cloudinaryUpload.js` to append `upload_preset` to `FormData` when returned by the signature endpoint, preserving client-side 5 MB / format pre-checks and existing `folder` / `allowed_formats` / RBAC protections.
- Documented `CLOUDINARY_UPLOAD_PRESET` in `Backend/.env.example`.

---

## 4. Additional Verification — `SEC-AUTH-02` Nonexistent-Account Login Path (Read-Only Inspection)

- Inspected `Backend/Controllers/authController.js` (`login`, lines 103–122):
  - When `!user`, `login` returns `401 INVALID_CREDENTIALS` (`"Invalid email or password"`) immediately **without** executing a dummy `bcrypt.compare(...)`.
  - Consequently, while HTTP status codes and response bodies are now identical for nonexistent, deactivated, and wrong-password active accounts, a timing difference (~bcrypt cost vs immediate return) remains for nonexistent emails.
  - Per Phase 4.3 instructions, `authController.js` was **not** modified in Group 3.

---

## 5. Test Commands & Exact Results

- **Backend Integration Suite (`npm test` against `TEST_MONGO_URI`):**
  - **19 passed, 0 failed, 0 skipped** across **10 suites** (`15.76s`).
  - Verified `SEC-RATE-01` (initial requests pass rate limiter; 6th+ requests return `429 RATE_LIMIT_EXCEEDED` on both `/notify` and `/newsletter/unsubscribe`).
  - Verified `SEC-UPLOAD-01` (`401` unauthenticated review upload signature, `403` customer on admin upload signature, `400` invalid admin upload type, `uploadPreset` signed and returned when `CLOUDINARY_UPLOAD_PRESET` is set, and `apiSecret` never exposed).
- **Frontend Unit/Component Tests (`npm test` — `vitest run`):**
  - **8 test files passed, 17/17 tests passed** (includes `cloudinaryUpload.test.js` testing >5 MB rejection, invalid extension rejection, and `upload_preset` `FormData` attachment).
- **Frontend ESLint (`npm run lint`) & Production Build (`npm run build`):**
  - **Passed** (`0` ESLint errors/warnings; Vite production build succeeded).

---

## 6. Remaining Risks & Provider-Side Verification Status

- **Cloudinary 5 MB Server-Side Enforcement Not Verified Live:** `CLOUDINARY_UPLOAD_PRESET` is currently **not set** in `Backend/.env`. Therefore, **provider-side 5 MB enforcement in Cloudinary is NOT verified** until an upload preset with a 5 MB max file size rule is created in the Cloudinary Console and its name is configured in `CLOUDINARY_UPLOAD_PRESET`.
- **Login Timing Side-Channel:** Nonexistent-account `login` requests still skip `bcrypt.compare` (see Section 4).

---

## 7. Group 1 & Group 2 Confirmation

- **Group 1 (`SEC-HTTP-01`, `SEC-VAL-01`):** Intact and passing in `integration.test.js` (`helmet` headers + `sanitizeMiddleware`).
- **Group 2 (`SEC-PAY-01`, `SEC-AUTH-01`, `SEC-AUTH-02`, `SEC-AUTH-03`):** Intact and passing in `integration.test.js` and `contexts.test.jsx`.
