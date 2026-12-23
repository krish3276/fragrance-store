# Phase 5.1C — Cloudinary Production Upload Security Report

**Project:** Aurelia — Maison de Parfum  
**Date:** 2026-12-23  
**Scope:** Cloudinary Signed Upload Security, Preset Enforcement & Media Validation (`SEC-UPLOAD-01`)

---

## 1. Files Inspected

- **Backend:** `Backend/Controllers/productController.js`, `Backend/Controllers/reviewController.js`, `Backend/routes/adminUploadRoutes.js`, `Backend/routes/reviewRoutes.js`, `Backend/utils/mediaValidation.js`, `Backend/config/env.js`, `Backend/.env.example`, `Backend/tests/integration.test.js`
- **Frontend:** `frontend/src/utils/cloudinaryUpload.js`, `frontend/src/utils/imageUrl.js`, `frontend/src/pages/ProductDetailPage.jsx`, `frontend/src/components/admin/ProductForm.jsx`, `frontend/src/components/admin/TaxonomyForm.jsx`, `frontend/src/components/admin/HeroBannerManager.jsx`, `frontend/src/components/admin/PromotionalOffersManager.jsx`, `frontend/src/components/admin/DiscoverySectionEditor.jsx`, `frontend/src/test/cloudinaryUpload.test.js`

---

## 2. Files Created & Modified

- **Created:**
  - `CLOUDINARY_UPLOAD_PRESET_SETUP.md`
  - `PHASE_5_1C_CLOUDINARY_SECURITY_REPORT.md`
- **Modified:**
  - `Backend/config/env.js` (added `CLOUDINARY_UPLOAD_PRESET` to required production env vars in `validateProductionEnv()`)
  - `Backend/Controllers/productController.js` (enforced `CLOUDINARY_UPLOAD_PRESET` presence when `NODE_ENV === "production"`)
  - `Backend/Controllers/reviewController.js` (enforced `CLOUDINARY_UPLOAD_PRESET` presence when `NODE_ENV === "production"`)
  - `Backend/tests/integration.test.js` (extended `Phase 5.1A` env test for `CLOUDINARY_UPLOAD_PRESET` and added `Phase 5.1C` media URL validation tests)

---

## 3. Existing Cloudinary Architecture

- **All upload flows use direct browser-to-Cloudinary signed uploads** (no `multer` / server-side file proxy):
  - **Admin (`uploadAdminImage`):** `POST /api/admin/uploads/signature` (`authMiddleware` + `adminMiddleware`) -> folders `fragrance-store/products`, `fragrance-store/categories`, `fragrance-store/collections`, `fragrance-store/banners`.
  - **Customer Reviews (`uploadReviewImage`):** `POST /api/reviews/upload-signature` (`authMiddleware`) -> folder `fragrance-store/reviews`.
- **Client-side UX pre-checks** in `frontend/src/utils/cloudinaryUpload.js` validate `file.size <= 5MB` and extensions (`jpg`, `jpeg`, `png`, `webp`), and append `upload_preset` to `FormData` when returned by the backend.

---

## 4. Backend & Frontend Security Verification

- **Backend Signature Endpoints:**
  - Sign `timestamp`, `folder`, `allowed_formats` (`jpg,jpeg,png,webp`), and `upload_preset` (when configured) via `cloudinary.utils.api_sign_request(..., apiSecret)`.
  - Never return `CLOUDINARY_API_SECRET` to clients.
  - Enforce `CLOUDINARY_UPLOAD_PRESET` presence in `NODE_ENV=production` both at startup (`validateProductionEnv()`) and inside `getUploadSignature` / `getReviewUploadSignature` (`500 CLOUDINARY_PRESET_NOT_CONFIGURED`).
  - Preserve RBAC (`401` unauthenticated, `403` customer on admin upload signature), folder allowlists, and `mediaValidation.js` rejection of `blob:` and `data:` URLs.
- **Frontend Compatibility:**
  - `uploadSignedImage` forwards `upload_preset` in `FormData` whenever `uploadPreset` is returned, matching the backend signature parameters.

---

## 5. Preset Configuration Requirements

See [CLOUDINARY_UPLOAD_PRESET_SETUP.md](file:///e:/fragrance-store/CLOUDINARY_UPLOAD_PRESET_SETUP.md):
- **Signing Mode:** Signed
- **Resource Type:** Image
- **Max File Size:** `5 MB` (`5242880` bytes)
- **Allowed Formats:** `jpg, jpeg, png, webp`

---

## 6. Automated Test Commands & Exact Results

- **Backend Integration Suite (`Set-Location e:\fragrance-store\Backend; npm test` against `TEST_MONGO_URI`):**
  - **23 passed, 0 failed, 0 skipped** across **14 suites** (`17.28s`).
  - Verified: `CLOUDINARY_UPLOAD_PRESET` required in `NODE_ENV=production`, `uploadPreset` signed and returned without `apiSecret`, `401`/`403` RBAC on signature endpoints, `blob:`/`data:` rejection in `mediaValidation.js`, and all prior auth/payment/order/health suites.
- **Frontend Unit/Component Tests (`Set-Location e:\fragrance-store\frontend; npm test`):**
  - **8 test files passed, 17/17 tests passed** (includes `cloudinaryUpload.test.js` verifying >5 MB rejection, unsupported format rejection, and `upload_preset` forwarding).
- **Frontend ESLint (`npm run lint`) & Vite Production Build (`VITE_API_URL="https://api.example.com/api" npx vite build`):**
  - **Passed** (`0` ESLint errors/warnings; Vite production build succeeded in `7.25s`).

---

## 7. Live Cloudinary Provider Test Results

- **Status: NOT RUN**
- **Reason:** `CLOUDINARY_UPLOAD_PRESET` is currently **not configured** in `Backend/.env` (`CLOUDINARY_UPLOAD_PRESET configured: false`), and live Cloudinary dashboard preset creation requires manual owner action.
- **`SEC-UPLOAD-01` Status:** **Remains Partially Remediated / Externally Pending** until the owner creates the signed 5 MB preset in Cloudinary Console, sets `CLOUDINARY_UPLOAD_PRESET`, and verifies `< 5 MB` success + `> 5 MB` and invalid-format rejection.

---

## 8. Confirmations

- No deployment, hosting configuration, MongoDB schema changes, Razorpay changes, real secret modifications, Git staging, or Git commits were performed.
