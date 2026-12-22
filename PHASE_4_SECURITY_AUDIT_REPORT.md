# Phase 4 — Complete Security Audit Report

**Project:** Aurelia — Maison de Parfum  
**Stack:** MongoDB / Mongoose, Express 5, Node.js, React 19, Vite, Tailwind CSS, Razorpay, Cloudinary  
**Audit Type:** Read-Only Security Audit (No Source Code Modified)  
**Date:** 2026-12-22

---

## 1. Executive Summary

Aurelia — Maison de Parfum demonstrates a **strong security baseline** in its core authentication (`tokenVersion`-bound JWTs, `bcryptjs`, SHA-256 single-use password reset tokens), role-based access control (`authMiddleware` + `adminMiddleware` mounted at the router level on every `/api/admin/*` module), Razorpay payment verification (`timingSafeEqual` HMAC verification, raw-body webhook parsing, `WebhookEvent` deduplication, server-side paise calculations), and media URL validation (`mediaValidation.js`).

However, the audit identified **0 Critical**, **0 High**, **5 Medium**, **3 Low**, and **2 Informational** findings that should be remediated before production launch—most notably the absence of `helmet` HTTP security headers, lack of global NoSQL operator sanitization (`$gt`/`$ne`), lack of server-side `max_file_size` enforcement in Cloudinary upload signatures, account-status enumeration on `login` (`403` before password check), absence of server-side JWT revocation on logout, and exposure of `paymentDetails.razorpaySignature` / `creationAttemptId` in customer order responses.

---

## 2. Project Security Architecture

- **Entry & Middleware (`Backend/server.js`):**
  - `app.set("trust proxy", 1)` for client IP resolution behind a single reverse proxy.
  - `cors` allowlist driven by `CORS_ORIGINS` (defaults to `http://localhost:5173` in non-production, empty in production).
  - `POST /api/payments/razorpay/webhook` mounted with `express.raw({ type: "application/json" })` **before** `express.json()`.
  - `generalApiLimiter` applied to `/api/*` (excluding `/api/payments/razorpay/webhook`).
  - Centralized `errorMiddleware` suppresses stack traces in HTTP responses (`INTERNAL_ERROR` 500).
- **Authentication & RBAC:**
  - Stateless `Bearer` JWT (`JWT_SECRET`, `JWT_EXPIRES_IN || "1d"`) verified in `authMiddleware`, which loads the active `User` and checks `decoded.tokenVersion === user.tokenVersion`.
  - `adminMiddleware` checks `req.user?.role === "admin"` on all 10 `admin*.js` route files.
- **Payments & Media:**
  - All monetary amounts are integer paise computed server-side (`Order`, `Cart`, `Coupon`).
  - Cloudinary uploads use server-signed parameters (`api_sign_request`) and `mediaValidation.js` blocks `blob:` and `data:` URLs on persisted records.

---

## 3. Authentication Findings

### SEC-AUTH-01 — No Server-Side Logout / Token Revocation Endpoint
- **Severity:** Medium
- **Status:** Confirmed (Code Inspection)
- **Affected File:** `Backend/Controllers/authController.js`, `Backend/routes/authRoutes.js`, `frontend/src/context/AuthContext.jsx` (`logout`)
- **Description:** Clicking Sign Out in the frontend only deletes `token` from `localStorage`. There is no `POST /api/auth/logout` endpoint to increment `user.tokenVersion`.
- **Evidence:** `authRoutes.js` exposes `/signup`, `/login`, `/forgot-password`, `/reset-password/:token`, `/profile`, and `/change-password`, with no `/logout` route.
- **Potential Impact:** A copied or exfiltrated JWT remains valid until its `1d` expiration even after the user signs out.
- **Verification:** Copy a valid Bearer token, sign out in the UI, and call `GET /api/auth/profile` with the copied token; it still returns `200 OK`.
- **Recommended Fix:** Add `POST /api/auth/logout` protected by `authMiddleware` that atomically increments `tokenVersion` (`$inc: { tokenVersion: 1 }`), and invoke it from frontend `logout()`.

### SEC-AUTH-02 — Deactivated Account Enumeration on Login
- **Severity:** Low
- **Status:** Confirmed (Code Inspection)
- **Affected File:** `Backend/Controllers/authController.js` (`login`, lines 113–128)
- **Description:** `login` checks `if (!user.isActive)` and returns `403 ACCOUNT_DISABLED` **before** verifying the password with `bcrypt.compare`.
- **Evidence:** Lines 113–120 execute `if (!user.isActive) return sendError(..., 403, "Your account has been deactivated", "ACCOUNT_DISABLED")` prior to `bcrypt.compare(String(password), user.password)`.
- **Potential Impact:** An unauthenticated attacker can probe email addresses to distinguish deactivated accounts from non-existent accounts without knowing any password.
- **Verification:** Submit `POST /api/auth/login` with a deactivated user's email and any wrong password; observe `403 ACCOUNT_DISABLED` instead of `401 INVALID_CREDENTIALS`.
- **Recommended Fix:** Perform `bcrypt.compare` first; only return `403 ACCOUNT_DISABLED` after verifying the password is correct (or return `401 INVALID_CREDENTIALS` uniformly).

### SEC-AUTH-03 — `User.password` Lacks Schema-Level `select: false`
- **Severity:** Low
- **Status:** Confirmed (Code Inspection)
- **Affected File:** `Backend/Models/user.js` (lines 63–67)
- **Description:** `resetPasswordToken` and `resetPasswordExpires` define `select: false`, but `password` does not. Every `User` query must manually remember `.select("-password ...")`.
- **Evidence:** `password: { type: String, required: true, minlength: 6 }` in `Backend/Models/user.js` (no `select: false`). Current `authMiddleware` and `userController` queries do exclude `-password`, so no current leak was found, but the schema default is fragile.
- **Potential Impact:** Any future query omitting `.select("-password")` could expose bcrypt hashes.
- **Recommended Fix:** Add `select: false` to `password` in `Backend/Models/user.js` and use `.select("+password")` explicitly in `login` and `changePassword`.

---

## 4. Authorization Findings

- **Passed Checks:**
  - All 10 admin route modules (`adminCategoryRoutes.js`, `adminCollectionRoutes.js`, `adminCouponRoutes.js`, `adminDashboardRoutes.js`, `adminOrderRoutes.js`, `adminProductRoutes.js`, `adminReviewRoutes.js`, `adminStorefrontRoutes.js`, `adminUploadRoutes.js`, `adminUserRoutes.js`) enforce `router.use(authMiddleware, adminMiddleware)`.
  - `signup` hardcodes `role: "customer"`.
  - `updateProfile` only updates `name` and `phone` (no `role` or `isActive` mass assignment).
  - `getMyOrderByNumber`, `cancelMyOrder`, `createRazorpayOrder`, and `verifyRazorpayPayment` verify `order.user.equals(req.userId)`.
  - `updateOwnReview` and `deleteOwnReview` verify review ownership.
  - Safe HTTP test confirmed `GET /api/admin/users` and `GET /api/orders` return `401` without a token.

---

## 5. API and Input Validation Findings

### SEC-VAL-01 — No Global NoSQL Operator Sanitization Middleware
- **Severity:** Medium
- **Status:** Confirmed (Code Inspection)
- **Affected File:** `Backend/server.js`
- **Description:** `server.js` mounts `express.json()` without stripping MongoDB `$` operators or dotted keys from `req.body` or `req.query` (e.g., `express-mongo-sanitize` or a custom sanitizer).
- **Evidence:** Inspected `Backend/server.js` lines 59–61 (`app.use(express.json())` with no sanitizer middleware). Most controllers cast inputs with `String(...)` or `parseSingleString(...)`, which mitigates many paths, but uncast object payloads in future/remaining handlers remain exposed.
- **Potential Impact:** If any endpoint passes an uncast object from `req.body`/`req.query` into a Mongoose filter, `$ne`/`$gt`/`$regex` operator injection could occur.
- **Recommended Fix:** Add a lightweight Express 5–compatible recursive key sanitizer middleware (stripping keys starting with `$` or containing `.`) right after `express.json()`, and set `express.json({ limit: "200kb" })`.

### SEC-VAL-02 — HTML Injection in Password Reset Email Body (Minor)
- **Severity:** Informational
- **Status:** Confirmed (Code Inspection)
- **Affected File:** `Backend/Controllers/authController.js` (`forgotPassword`, line 297)
- **Description:** `resetUrl` is constructed from `FRONTEND_URL` + `crypto.randomBytes(32).toString("hex")`, which is safe because `rawToken` is hex and `FRONTEND_URL` is server-configured. Ensure `FRONTEND_URL` is never derived from `req.headers.host` or `Origin`.

---

## 6. Rate Limiting Findings

### SEC-RATE-01 — Unthrottled Public Stock-Alert & Newsletter Unsubscribe Endpoints
- **Severity:** Low
- **Status:** Confirmed (Code Inspection)
- **Affected File:** `Backend/routes/productRoutes.js` (line 9), `Backend/routes/storefrontRoutes.js` (line 17)
- **Description:** `POST /api/products/:productId/notify` (`subscribeStockAlert`) and `POST /api/newsletter/unsubscribe` only use `generalApiLimiter` (200 req/15min) instead of `publicFormLimiter` (5 req/15min), unlike `/contact` and `/newsletter/subscribe`.
- **Evidence:** `productRoutes.js`: `router.post("/:productId/notify", subscribeStockAlert);` without `publicFormLimiter`.
- **Potential Impact:** Higher spam/abuse allowance on stock-alert subscriptions (which trigger MX DNS lookups / DB writes).
- **Recommended Fix:** Apply `publicFormLimiter` to `POST /api/products/:productId/notify` and `POST /api/newsletter/unsubscribe`.

- **Passed Checks:** `authLimiter` (10/15min) protects `/signup`, `/login`, `/forgot-password`, `/reset-password/:token`; `paymentLimiter` (20/15min) protects `/razorpay/create-order` and `/razorpay/verify`; `trust proxy` is set to `1` (preventing arbitrary `X-Forwarded-For` spoofing beyond the first proxy hop).

---

## 7. CORS and HTTP Security Findings

### SEC-HTTP-01 — Missing `helmet` HTTP Security Headers & CSP
- **Severity:** Medium
- **Status:** Confirmed (Code Inspection)
- **Affected File:** `Backend/server.js`
- **Description:** `helmet` is not installed or mounted in `Backend/server.js`.
- **Evidence:** `Backend/server.js` lines 1–60 contain no `helmet` import or security header middleware.
- **Potential Impact:** API responses lack `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, and `Strict-Transport-Security` (when behind HTTPS).
- **Verification:** Inspect response headers on `GET /api/products`; `X-Content-Type-Options` and `X-Frame-Options` are absent.
- **Recommended Fix:** Install and mount `helmet()` in `Backend/server.js` (and configure CSP headers on the static/CDN host serving the React SPA).

- **CORS Passed Check:** In `Backend/server.js` lines 38–50, `NODE_ENV === "production"` defaults `allowedOrigins` to `""` (no localhost or `*` wildcard), and `localhost:5173` fallback is active only when `NODE_ENV !== "production"`.

---

## 8. Cloudinary and File Upload Security Findings

### SEC-UPLOAD-01 — Cloudinary Signed Upload Signature Does Not Enforce `max_file_size` Server-Side
- **Severity:** Medium
- **Status:** Confirmed (Code Inspection)
- **Affected File:** `Backend/Controllers/reviewController.js` (`getReviewUploadSignature`, lines 78–92), `Backend/Controllers/productController.js` (`getUploadSignature`, lines 645–665)
- **Description:** Both upload signature endpoints return `maxFileSize: 5 * 1024 * 1024` to the frontend UI, **but do not include a file-size restriction in the signed Cloudinary parameters** (`paramsToSign` only signs `timestamp`, `folder`, `allowed_formats`).
- **Evidence:**
  ```js
  const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder, allowed_formats: allowedFormats.join(",") },
      apiSecret
  );
  ```
- **Potential Impact:** An authenticated customer calling `POST /api/reviews/upload-signature` can use the valid signature to upload oversized files directly to Cloudinary, bypassing the 5 MB frontend limit.
- **Recommended Fix:** Enforce upload size limits via a signed Cloudinary `upload_preset` (configured with max file size 5 MB) or server-side proxy/webhook validation, and add `publicFormLimiter` / tighter per-user rate limiting on `/api/reviews/upload-signature`.

- **Passed Checks:** `mediaValidation.js` (`validateMediaUrl`, `sanitizeMediaUrlArray`) is enforced across products, categories, collections, and storefront banners/offers/discovery, rejecting `blob:` and `data:` URLs. `reviewController.js` (`sanitizeReviewImages`) enforces max 3 `http`/`https` URLs per review.

---

## 9. Razorpay Payment Security Findings

### SEC-PAY-01 — `paymentDetails.razorpaySignature` & Internal Lock Fields Returned to Customers
- **Severity:** Medium
- **Status:** Confirmed (Code Inspection)
- **Affected File:** `Backend/Models/order.js` (lines 105–130), `Backend/Controllers/orderController.js` (`getMyOrders`, `getMyOrderByNumber`, lines 469–510)
- **Description:** `Order.find(filter)` and `Order.findOne(query)` in customer order endpoints return the entire `Order` document without excluding internal `paymentDetails` fields (`razorpaySignature`, `creationAttemptId`, `orderCreationStatus`, `orderCreationStartedAt`).
- **Evidence:** `orderController.js` line 470 (`Order.find(filter)...`) and line 496 (`Order.findOne(query).populate(...)`) have no `.select("-paymentDetails.razorpaySignature -paymentDetails.creationAttemptId")`.
- **Potential Impact:** Exposes the HMAC payment signature and internal concurrency-lock metadata to the customer client (redundant exposure of cryptographic proof).
- **Recommended Fix:** Add `select: false` on `paymentDetails.razorpaySignature` and `paymentDetails.creationAttemptId` in `Backend/Models/order.js` (or explicitly exclude them in customer order queries).

- **Passed Checks:**
  - `verifyCheckoutSignature` and `verifyWebhookSignature` use `crypto.timingSafeEqual`.
  - Raw request body (`express.raw`) is mounted before `express.json()` for `/api/payments/razorpay/webhook`.
  - `WebhookEvent` enforces `eventId` uniqueness (`11000` idempotency) and PII-free normalized payloads.
  - Order amounts, discounts, shipping, and currency (`INR`) are strictly computed server-side.
  - Safe probe confirmed `POST /api/payments/razorpay/webhook` rejects missing/invalid signatures with `400`, and `verifyCheckoutSignature` / `verifyWebhookSignature` return `false` on invalid dummy signatures.

---

## 10. E-commerce Business Logic Findings

- **Passed Checks:**
  - Cart quantities are validated against live variant stock; checkout runs inside MongoDB transactions/atomic stock decrements.
  - Coupon validation and usage limits are enforced server-side (`couponController.js` / `orderController.js`).
  - Customer self-cancellation is restricted to `Pending` and `Confirmed` orders; stock and coupon usage are restored atomically on cancellation.
  - `productController.js` uses `escapeRegex` for search queries and `parsePagination` with bounded `limit` (1–50).
  - Review creation enforces verified purchase and approval moderation.

---

## 11. Database Security Findings

- **Passed Checks:**
  - `connectDB` (`Backend/config/db.js`) connects using `process.env.MONGO_URI` and exits cleanly on failure without printing credentials.
  - Mongoose schema validation enforces integer paise (`Number.isInteger`) on prices/totals, enum constraints on `role`, `gender`, `orderStatus`, and `paymentMethod`.
  - Invalid ObjectIds are handled cleanly by `mongoose.Types.ObjectId.isValid(...)` and `errorMiddleware` (`CastError` -> `400 INVALID_ID`).

---

## 12. Environment and Secret Management Findings

- **Passed Checks:**
  - `.gitignore` excludes `.env` and `.env.*` (except `!.env.example`), `*.pem`, `*.key`, `*.crt`.
  - `git ls-files` and `git log` confirmed **0** `.env`, `.pem`, or `.key` files are tracked or committed in Git history.
  - `Backend/.env.example` contains only placeholder descriptions (no real credentials).
  - Frontend contains no backend secrets (`RAZORPAY_KEY_SECRET`, `CLOUDINARY_API_SECRET`, `JWT_SECRET`, `MONGO_URI` are strictly server-side).

---

## 13. Dependency Security Findings

- **Frontend (`npm audit --json`):** **0 vulnerabilities** (`0` critical, `0` high, `0` moderate, `0` low).
- **Backend (`npm audit --json`):** **2 moderate vulnerabilities** (`0` critical, `0` high, `0` low):
  - `minimatch` (ReDoS / globparts amplification) via `nodemon` (dev/local runner dependency).
- **Recommendation:** Update `nodemon` in a planned maintenance window; no urgent production runtime vulnerability exists.

---

## 14. Frontend Security Findings

### SEC-FE-01 — JWT Stored in `localStorage` (XSS Exposure Surface)
- **Severity:** Low (Informational / Architectural Trade-off)
- **Status:** Confirmed (Code Inspection)
- **Affected File:** `frontend/src/api/api.js`, `frontend/src/context/AuthContext.jsx`
- **Description:** The JWT is stored in `localStorage.getItem("token")`.
- **Evidence:** `AuthContext.jsx` lines 8, 44, 53, 67 and `api.js` line 11 read/write `localStorage` `"token"`.
- **Mitigation Status:** No `dangerouslySetInnerHTML`, `eval()`, or `innerHTML` usage was found anywhere in `frontend/src/**`.
- **Recommended Fix:** Keep React's automatic JSX escaping strictly enforced (never introduce `dangerouslySetInnerHTML`), add a strict CSP in production, and consider migrating to `HttpOnly; Secure; SameSite=Lax` cookies in a future hardening phase if cross-origin deployment permits.

---

## 15. Security Test Results (Safe Non-Destructive Checks)

| Check | Target / Method | Result |
|---|---|---|
| Unauthenticated admin access | `GET /api/admin/users` (no token) | **Passed** (`401`) |
| Unauthenticated customer orders | `GET /api/orders` (no token) | **Passed** (`401`) |
| Invalid ObjectId handling | `GET /api/products/invalid-id/reviews` | **Passed** (`400 INVALID_ID`) |
| Webhook missing/invalid signature | `POST /api/payments/razorpay/webhook` | **Passed** (`400`) |
| Razorpay HMAC dummy check | `verifyCheckoutSignature` & `verifyWebhookSignature` | **Passed** (`false` returned) |
| Git secret history scan | `git ls-files` & `git log` for `.env`/`.pem`/`.key` | **Passed** (`0` matches) |
| Dependency audit | `npm audit --json` (Backend & Frontend) | **Passed** (`0` critical/high; 2 moderate dev-only in `nodemon`) |

---

## 16. Summary of Findings by Severity

| Severity | Count | Finding IDs |
|---|---:|---|
| Critical | 0 | — |
| High | 0 | — |
| Medium | 5 | `SEC-AUTH-01`, `SEC-VAL-01`, `SEC-HTTP-01`, `SEC-UPLOAD-01`, `SEC-PAY-01` |
| Low | 3 | `SEC-AUTH-02`, `SEC-AUTH-03`, `SEC-RATE-01` |
| Informational | 2 | `SEC-VAL-02`, `SEC-FE-01` |

---

## 17. Potential Risks Requiring Verification in Production

1. **HTTPS & HSTS Enforcement:** Verify the reverse proxy / hosting platform enforces HTTPS redirects and sets `Strict-Transport-Security`.
2. **Production `CORS_ORIGINS` & `FRONTEND_URL`:** Ensure `NODE_ENV=production` and `CORS_ORIGINS` / `FRONTEND_URL` are set exclusively to the production domain.
3. **Cloudinary Upload Preset Limits:** Verify whether Cloudinary account-level/preset max file size (5 MB) is configured in the Cloudinary dashboard.

---

## 18. Recommended Order for Phase 4.1 Remediation

1. **Mount `helmet()` and key-sanitization middleware + explicit `express.json({ limit: "200kb" })`** in `Backend/server.js` (`SEC-HTTP-01`, `SEC-VAL-01`).
2. **Hide `paymentDetails.razorpaySignature` and `creationAttemptId`** via `select: false` in `Backend/Models/order.js` (`SEC-PAY-01`).
3. **Add `POST /api/auth/logout`** to increment `tokenVersion` on sign-out (`SEC-AUTH-01`), and move `isActive` check after `bcrypt.compare` in `login` (`SEC-AUTH-02`).
4. **Add `select: false` to `User.password`** in `Backend/Models/user.js` (`SEC-AUTH-03`).
5. **Apply `publicFormLimiter`** to stock-alert and newsletter-unsubscribe routes (`SEC-RATE-01`), and enforce Cloudinary `upload_preset` size limits (`SEC-UPLOAD-01`).

---

## 19. Overall Security Assessment

**Assessment: Good / Pre-Production Ready with Minor Hardening Required.**  
No Critical or High vulnerabilities were identified. Addressing the 5 Medium findings in Phase 4.1 will bring the application to a production-hardened security posture.
