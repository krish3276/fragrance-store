# Phase 5.1 — Production Configuration Audit (Read-Only)

**Project:** Aurelia — Maison de Parfum  
**Date:** 2026-12-22  
**Mode:** Read-Only Inspection (No Files Modified)

---

## 1. Backend Configuration Audit

| Variable / Area | Location | Classification | Current Behavior | Production Risk | Recommended Correction | Manual Dashboard Config? |
|---|---|---|---|---|---|---|
| `NODE_ENV` | `Backend/.env`, `Backend/server.js` | **WARNING** | Currently `development` in `.env`. | Leaves dev CORS fallback (`http://localhost:5173`) active if deployed as-is. | Set `NODE_ENV=production` in production environment. | Yes (Hosting Env) |
| `PORT` | `Backend/server.js` | **PASS** | `process.env.PORT \|\| 5000`. | None; honors PaaS-injected `PORT`. | Keep as-is. | No |
| `MONGO_URI` | `Backend/config/db.js` | **PASS** | Reads `process.env.MONGO_URI` (note: not `MONGODB_URI`), configured in `.env`. | App exits cleanly if missing; ensure production uses dedicated Atlas cluster (not dev/test DB). | Set production `MONGO_URI` in hosting secrets. | Yes (MongoDB Atlas / Hosting) |
| `JWT_SECRET` & `JWT_EXPIRES_IN` | `Backend/Controllers/authController.js`, `authmiddleware.js` | **PASS** | `JWT_SECRET` configured (128 chars); `JWT_EXPIRES_IN=1d`. | Rotate to a unique production-only secret before launch. | Set unique production `JWT_SECRET`. | Yes (Hosting Env) |
| `CORS_ORIGINS` | `Backend/server.js` (lines 38–50) | **WARNING** | Currently `http://localhost:5173`. In production, unset `CORS_ORIGINS` defaults to `""` (fail-closed). | All browser API calls from production frontend will fail CORS if `CORS_ORIGINS` is not updated. | Set `CORS_ORIGINS=https://<your-frontend-domain>`. | Yes (Hosting Env) |
| `FRONTEND_URL` / `CLIENT_URL` | `authController.js` (L277), `storefrontController.js` (L489), `emailService.js` (L18), `productController.js` (L559) | **WARNING** | Falls back to `"http://localhost:5173"`. `productController.js` reads `CLIENT_URL` while others read `FRONTEND_URL`. | Password reset, stock-alert, and newsletter unsubscribe emails will contain `localhost:5173` links if `FRONTEND_URL`/`CLIENT_URL` are unset or inconsistent. | Standardize on `FRONTEND_URL`, fail/warn in production if unset, and set `FRONTEND_URL=https://<your-frontend-domain>`. | Yes (Hosting Env) |
| `CLOUDINARY_CLOUD_NAME` / `API_KEY` / `API_SECRET` | `Backend/Controllers/productController.js`, `reviewController.js` | **PASS** | All three are configured server-side and never sent in `VITE_*`. | None for credentials. | Keep server-side only. | No |
| `CLOUDINARY_UPLOAD_PRESET` | `Backend/.env`, `productController.js`, `reviewController.js` | **NOT CONFIGURED** / **NOT VERIFIED** | Code supports signing `CLOUDINARY_UPLOAD_PRESET`, but it is **unset** in `Backend/.env`. | Without a 5 MB-capped Cloudinary upload preset, server-side 5 MB file-size enforcement on direct uploads is not active. | Create a signed 5 MB preset in Cloudinary Console and set `CLOUDINARY_UPLOAD_PRESET`. | Yes (Cloudinary Console + Env) |
| `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` | `Backend/utils/razorpayClient.js`, `Backend/.env` | **PASS (Test Mode)** | `RAZORPAY_KEY_ID` uses `rzp_test_` prefix; `RAZORPAY_KEY_SECRET` set server-side only. | Using test keys in production would accept fake test payments. | Switch to `rzp_live_` credentials only at production cutover. | Yes (Razorpay Dashboard + Env) |
| `RAZORPAY_WEBHOOK_SECRET` | `Backend/utils/razorpayClient.js`, `Backend/.env` | **NOT CONFIGURED** | Unset in `Backend/.env`. `verifyWebhookSignature()` returns `false` when unset. | **All Razorpay webhooks will fail with `400 INVALID_WEBHOOK_SIGNATURE`**, breaking async payment/refund reconciliation. | Configure webhook in Razorpay Dashboard and set `RAZORPAY_WEBHOOK_SECRET`. | Yes (Razorpay Dashboard + Env) |
| `SMTP_*` & `EMAIL_FROM` | `Backend/utils/email.js`, `Backend/.env` | **PASS** | `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` configured (`RESEND_API_KEY` unused/unset). | Verify SMTP provider sending limits and SPF/DKIM for production domain. | Confirm production SMTP credentials & sender reputation. | Yes (SMTP Provider) |
| Rate Limiting & Error Handling | `rateLimitMiddleware.js`, `errorMiddleware.js` | **PASS** | `authLimiter`, `paymentLimiter`, `publicFormLimiter`, `generalApiLimiter` active; `errorMiddleware` hides stack traces (`500 INTERNAL_ERROR`). | Multi-instance scaling would need a shared Redis store for `express-rate-limit` (in-memory store is fine for single-instance). | Keep as-is for single instance. | No |

---

## 2. Frontend Configuration Audit

| Area | Location | Classification | Current Behavior | Production Risk | Recommended Correction | Manual Dashboard Config? |
|---|---|---|---|---|---|---|
| `VITE_API_URL` | `frontend/src/api/api.js` (L4) | **BLOCKER** | `baseURL: import.meta.env.VITE_API_URL \|\| "http://localhost:5000/api"`. No `frontend/.env` or `frontend/.env.example` exists. | If `VITE_API_URL` is omitted during production `vite build`, the deployed SPA will call `http://localhost:5000/api` on user devices. | Add `frontend/.env.example` and configure `VITE_API_URL=https://<your-api-domain>/api` in frontend build env. | Yes (Frontend Hosting Env) |
| `VITE_*` Secret Exposure | `frontend/src/**` | **PASS** | Only `import.meta.env.VITE_API_URL` is referenced; zero secrets in `frontend/src/`. | None. | Maintain discipline: never prefix secrets with `VITE_`. | No |

---

## 3. Deployment & Infrastructure Audit

| Area | Location | Classification | Current Behavior | Production Risk | Recommended Correction | Manual Dashboard Config? |
|---|---|---|---|---|---|---|
| Deployment Platform Files | Repo root, `Backend/`, `frontend/` | **NOT CONFIGURED** | No `vercel.json`, `netlify.toml`, `render.yaml`, `Procfile`, or `Dockerfile` exists. | Deployment commands, root directories (`Backend` vs `frontend`), and build settings must be configured manually or committed. | Define target platform config (`Backend`: `npm start`; `frontend`: `npm run build` -> `dist/`). | Yes (Hosting Setup) |
| SPA Rewrite Rules | `frontend/` | **BLOCKER** | No `vercel.json` / `_redirects` SPA rewrite (`/* -> /index.html`). | Direct navigation or browser refresh on `/shop`, `/product/:slug`, `/orders`, or `/admin/*` will return `404` on static hosts. | Add platform SPA rewrite rule (`/* -> /index.html`, status `200`). | Yes (or config file) |
| Backend Health Endpoint | `Backend/server.js` | **WARNING** | No `/health` or `/api/health` route exists; unmatched paths return `404`. | PaaS health checks (Render/Railway/ALB) will fail if pointed to `/health`. | Add lightweight `GET /health` returning `200 { status: "ok" }` (before rate limiter or excluded). | No |

---

## 4. Payment & Cloudinary Summary

- **Razorpay Payment Safety (`PASS` for code, `NOT CONFIGURED` for webhook secret):**
  - No live or secret Razorpay credentials exist in `frontend/`.
  - `RAZORPAY_KEY_ID` is strictly in **TEST** mode (`rzp_test_*`).
  - Payment amounts, currency (`INR`), and HMAC-SHA256 signature verification (`crypto.timingSafeEqual`) execute strictly server-side.
  - `RAZORPAY_WEBHOOK_SECRET` must be configured before live/staging webhook testing.
- **Cloudinary (`NOT CONFIGURED` / `NOT VERIFIED`):**
  - Backend signing and frontend `upload_preset` forwarding are implemented in code, but `CLOUDINARY_UPLOAD_PRESET` is unset in `Backend/.env`, so provider-side 5 MB enforcement is **not verified**.

---

## 5. Pre-Production Checklist (Required Before Phase 5.2 / Launch)

1. Configure `VITE_API_URL` in frontend build environment and add SPA rewrite (`/* -> /index.html`).
2. Add `GET /health` endpoint in `Backend/server.js` and unify `CLIENT_URL` -> `FRONTEND_URL` in `productController.js`.
3. Set `NODE_ENV=production`, `CORS_ORIGINS`, `FRONTEND_URL`, `RAZORPAY_WEBHOOK_SECRET`, and `CLOUDINARY_UPLOAD_PRESET` (with 5 MB limit in Cloudinary Console) in production hosting secrets.
4. Keep Razorpay in `rzp_test_` mode for staging smoke tests; switch to `rzp_live_` only at final production cutover.
