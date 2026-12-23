# Phase 5.2A — Production Deployment Readiness Audit (Read-Only)

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Date:** 2026-12-23  
**Mode:** Read-Only, Hosting-Platform-Independent Audit (No Source Files Modified)

---

## 1. Files Inspected

- **Frontend:** `frontend/package.json`, `frontend/vite.config.js`, `frontend/.env.example`, `frontend/src/api/api.js`, `frontend/src/App.jsx`, `frontend/dist/index.html`, `frontend/dist/assets/*.js`
- **Backend:** `Backend/package.json`, `Backend/server.js`, `Backend/config/db.js`, `Backend/config/env.js`, `Backend/.env.example`, `Backend/Middleware/errorMiddleware.js`, `Backend/Middleware/sanitizeMiddleware.js`, `Backend/Middleware/rateLimitMiddleware.js`, `Backend/utils/razorpayClient.js`

---

## 2. Checks Performed & Status Summary

| Area | Check | Status | Evidence |
|---|---|---|---|
| Frontend Build Guard | `vite build` blocks missing or localhost `VITE_API_URL` | **PASS** | `frontend/vite.config.js` (`validateProductionApiEnv`, `apply: "build"`); verified in Phase 5.1A/5.1C. |
| Frontend Bundle Scan | No `localhost:5000`, `127.0.0.1`, or backend secrets in `frontend/dist/` | **PASS** | `Select-String` across `dist/assets/*.js` & `dist/index.html` returned `0` matches. |
| Frontend SPA Routing | Client-side routes (`/shop`, `/product/:slug`, `/orders`, `/admin/*`) require SPA fallback | **BLOCKED** | `App.jsx` uses `BrowserRouter`, and no platform rewrite (`/* -> /index.html`) is configured yet (awaiting hosting choice). |
| Backend Startup & `/health` | `validateProductionEnv()` -> `connectDB()` -> `startBackgroundWorkers()` -> `listen()`; `GET /health` returns `200`/`503` | **PASS** | Verified in `Backend/server.js`, `Backend/config/env.js`, `Backend/config/db.js`, and Phase 5.1B integration tests (`23/23` passed). |
| CORS & HTTP Security | Strict `CORS_ORIGINS` allowlist in production (`""` fallback when unset), `helmet()`, `express.json({ limit: "200kb" })`, `sanitizeMiddleware`, `errorMiddleware` | **PASS** | `Backend/server.js` (L39–67) & `errorMiddleware.js` (returns `500 INTERNAL_ERROR` without stack traces). |
| HTTPS Enforcement | `validateProductionEnv()` enforces `https://` on `FRONTEND_URL` & `CORS_ORIGINS` | **WARNING** | App validates env URLs, but TLS termination & HTTP→HTTPS redirects must be enforced at the reverse proxy/CDN. |
| Cloudinary Preset | `CLOUDINARY_UPLOAD_PRESET` configured & required in production | **WARNING / NOT TESTED** | `Backend/.env` now has `CLOUDINARY_UPLOAD_PRESET` set (`true`), and `env.js` requires it in prod; live >5 MB upload rejection against Cloudinary servers is **NOT TESTED** here. |
| Razorpay Webhook Secret | `RAZORPAY_WEBHOOK_SECRET` configured | **FAIL (Warning for Staging)** | `Backend/.env` shows `RAZORPAY_WEBHOOK_SECRET` unset (`false`); `razorpayClient.js` rejects all webhooks with `400` until configured in production/staging. |
| Razorpay Mode | Test vs Live separation | **PASS (Test Mode)** | `RAZORPAY_KEY_ID` is `rzp_test_*`; keep test mode for staging, switch to `rzp_live_*` only at final cutover. |

---

## 3. Build & Start Commands

- **Frontend Build Command:** `npm run build` (in `frontend/`, with `VITE_API_URL=https://<backend-domain>/api`) → Output directory: `frontend/dist/`
- **Backend Start Command:** `npm start` (`node ./server.js` in `Backend/`)

---

## 4. Platform-Independent Environment Variable Inventory

| Variable | Side | Required? | Purpose | Required in Prod? | Secret? |
|---|---|---|---|---|---|
| `VITE_API_URL` | Frontend | Required for build | Backend `/api` base URL | Yes | No |
| `NODE_ENV` | Backend | Required in prod | Enables production validation & CORS mode | Yes (`production`) | No |
| `PORT` | Backend | Optional (default `5000`) | HTTP listen port | PaaS-injected | No |
| `MONGO_URI` | Backend | Required | MongoDB Atlas connection string | Yes | Yes |
| `JWT_SECRET` | Backend | Required | Signs/verifies Bearer JWTs | Yes | Yes |
| `JWT_EXPIRES_IN` | Backend | Optional (default `1d`) | JWT lifetime | Recommended | No |
| `FRONTEND_URL` | Backend | Required in prod | Storefront origin for email links (`https://`) | Yes | No |
| `CORS_ORIGINS` | Backend | Required in prod | Comma-separated allowed browser origins (`https://`) | Yes | No |
| `CLOUDINARY_CLOUD_NAME` | Backend | Required | Cloudinary cloud identifier | Yes | No |
| `CLOUDINARY_API_KEY` | Backend | Required | Cloudinary API key | Yes | No |
| `CLOUDINARY_API_SECRET` | Backend | Required | Signs Cloudinary upload requests | Yes | Yes |
| `CLOUDINARY_UPLOAD_PRESET` | Backend | Required in prod | Signed 5 MB image preset name | Yes | No |
| `RAZORPAY_KEY_ID` | Backend | Required for payments | Razorpay public key (`rzp_test_` / `rzp_live_`) | Yes | No |
| `RAZORPAY_KEY_SECRET` | Backend | Required for payments | Razorpay API & checkout HMAC secret | Yes | Yes |
| `RAZORPAY_WEBHOOK_SECRET` | Backend | Required for webhooks | Verifies Razorpay webhook HMACs | Yes | Yes |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Backend | Required for emails | Transactional & reset emails | Yes | `SMTP_PASS`: Yes |

---

## 5. Platform-Independent Deployment Requirements

1. **MongoDB Atlas:** Dedicated production cluster, `mongodb+srv://` TLS URI in `MONGO_URI`, least-privilege DB user, and network IP/peering access for the backend host.
2. **Backend Host:** Node.js runtime running `npm start` in `Backend/`, health probe pointed to `GET /health` (`200 OK`), HTTPS reverse proxy forwarding `X-Forwarded-For` (matches `trust proxy: 1`).
3. **Frontend Static/CDN Host:** Build `frontend/` with `npm run build` (`VITE_API_URL` set to production backend `/api`), serve `frontend/dist/`, and configure **SPA rewrite (`/* -> /index.html`, HTTP 200)**.

---

## 6. Recommended Remediation Order Before Launch

1. **Choose hosting providers & configure SPA rewrite (`/* -> /index.html`)** on the frontend host (**BLOCKER**).
2. **Configure `RAZORPAY_WEBHOOK_SECRET`** in Razorpay Dashboard & backend env (**FAIL** for async webhook processing).
3. **Run live Cloudinary 5 MB upload test** against the configured `CLOUDINARY_UPLOAD_PRESET` (`< 5 MB` pass, `> 5 MB` reject).
4. **Provision production Atlas DB, set all production env vars (`NODE_ENV=production`, HTTPS `FRONTEND_URL`/`CORS_ORIGINS`, `VITE_API_URL`), and run staging smoke tests** before switching Razorpay to `rzp_live_`.

---

## 7. Overall Verdict

**NOT YET DEPLOYMENT-READY (1 Blocker: SPA Rewrite / Hosting Config; 1 Missing Secret: `RAZORPAY_WEBHOOK_SECRET`; 1 Unverified External Check: Live Cloudinary 5 MB Rejection).**  
All application-level code, security middleware, health checks, and build/env guards passed verification.
