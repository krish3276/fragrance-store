# Cloudinary Upload Preset Setup Guide (`CLOUDINARY_UPLOAD_PRESET`)

**Project:** Aurelia — Maison de Parfum  
**Purpose:** Configure provider-side 5 MB file size and format enforcement in Cloudinary for all signed admin and customer uploads (`SEC-UPLOAD-01`).

---

## 1. Create the Signed Upload Preset in Cloudinary

1. Sign in to the **Cloudinary Console**.
2. Go to **Settings** (gear icon) → **Upload** → **Upload presets**.
3. Click **Add upload preset**.
4. Configure the preset with these exact settings:
   - **Upload preset name:** e.g. `aurelia_signed_5mb` (copy this exact name for Step 2).
   - **Signing Mode:** **Signed** *(never select Unsigned)*.
   - **Resource Type:** **Image**.
   - **Allowed formats:** `jpg, jpeg, png, webp`.
   - **Max file size (image):** `5242880` bytes (`5 MB`).
   - **Use asset folder / Folder:** Leave blank or allow dynamic folder overrides so the backend continues organizing uploads into:
     - `fragrance-store/products`
     - `fragrance-store/categories`
     - `fragrance-store/collections`
     - `fragrance-store/banners`
     - `fragrance-store/reviews`
5. Click **Save**.

---

## 2. Configure Backend Environment Variable

Add the preset name (never the Cloudinary API secret) to `Backend/.env` and your production hosting environment:

```env
CLOUDINARY_UPLOAD_PRESET=aurelia_signed_5mb
```

> **Important:** In `NODE_ENV=production`, backend startup (`validateProductionEnv()`) and upload-signature endpoints require `CLOUDINARY_UPLOAD_PRESET` to be set.

---

## 3. Safe Verification Checklist (Using a Test Folder / Copy)

After setting `CLOUDINARY_UPLOAD_PRESET` and restarting the backend:

1. **Valid image (< 5 MB, `.jpg` / `.png` / `.webp`):**
   - Upload via Admin Product/Banner form or Customer Review form.
   - Expected: `POST /api/admin/uploads/signature` or `POST /api/reviews/upload-signature` returns `uploadPreset`, and Cloudinary accepts the upload and returns a `https://res.cloudinary.com/...` URL.
2. **Oversized image (> 5 MB):**
   - Bypass the frontend pre-check (e.g., send a >5 MB file directly to Cloudinary using a signed payload from `/api/reviews/upload-signature`).
   - Expected: Cloudinary rejects the upload with HTTP `400` (`File size too large`).
3. **Unsupported file format (e.g., `.svg`, `.pdf`, `.exe`):**
   - Attempt direct upload with the signed payload.
   - Expected: Cloudinary rejects the upload (`Invalid image file` / format not allowed).

---

## 4. Evidence Required for Final Closure

Record these non-secret confirmation details once configured:
- Cloudinary Cloud Name
- Upload Preset Name
- Signed Mode Confirmed (`Signed`)
- Max File Size Confirmed (`5 MB` / `5242880` bytes)
- Allowed Formats Confirmed (`jpg, jpeg, png, webp`)
- Observed pass/fail results for `< 5 MB`, `> 5 MB`, and invalid-format test uploads.
