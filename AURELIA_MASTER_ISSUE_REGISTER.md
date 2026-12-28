# Aurelia — Master Issue Register (`AURELIA_MASTER_ISSUE_REGISTER.md`)

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Date:** 2026-12-28  
**Total Entries:** 52 (`41` Confirmed Defects/Findings, `4` Suspected/Previously Reported Risks, `2` Intentionally Deferred Features, `5` External Verification Pending)

---

## Summary Table

| ID | Category | Severity | Problem | Verification Status | File/Location |
|---|---|---|---|---|---|
| AUD-BE-01 | SECURITY | HIGH | `sanitizeMiddleware` `req.query` sanitization is a no-op in Express 5 | CONFIRMED | `Backend/Middleware/sanitizeMiddleware.js:31` |
| AUD-BE-02 | BUG | HIGH | Order confirmation email checks `order.discountAmount` instead of `order.discount` | CONFIRMED | `Backend/services/emailService.js:122` |
| AUD-BE-03 | BUG | HIGH | Cancellation email reads `order.refundStatus` instead of `order.paymentDetails.refundStatus` | CONFIRMED | `Backend/services/emailService.js:159` |
| AUD-BE-04 | BUG | HIGH | `getDashboardAnalytics` includes unpaid `Pending` Razorpay orders | CONFIRMED | `Backend/Controllers/dashboardController.js:166-168` |
| AUD-BE-05 | DEPLOYMENT | HIGH | `validateProductionEnv()` omits Razorpay and SMTP env vars | CONFIRMED | `Backend/config/env.js:35-51` |
| AUD-BE-06 | SECURITY | MEDIUM | `forgotPassword` has SMTP timing side-channel and returns 500 on SMTP failure | CONFIRMED | `Backend/Controllers/authController.js:262-286` |
| AUD-BE-07 | BUG | MEDIUM | `subscribeNewsletter` awaits SMTP after DB upsert (500 even when subscribed) | CONFIRMED | `Backend/Controllers/storefrontController.js:508-526` |
| AUD-BE-08 | BUG | MEDIUM | Invalid boolean query params silently coerced to `false` in 3 admin endpoints | CONFIRMED | `Backend/Controllers/couponController.js:206`, `reviewController.js:306`, `storefrontController.js:567` |
| AUD-BE-09 | DATA | MEDIUM | `updateProduct` skips existence validation for `category`/`collections` IDs | CONFIRMED | `Backend/Controllers/productController.js:441-443` |
| AUD-BE-10 | RELIABILITY | MEDIUM | Background workers skip `isStopped` inside batch loops; shutdown doesn't await in-flight jobs | CONFIRMED | `Backend/workers/backgroundWorkers.js:32-215`, `server.js:171-183` |
| AUD-BE-11 | DATA | MEDIUM | `isRetryableTransactionError` retries non-transient `E11000` errors | CONFIRMED | `Backend/utils/transaction.js:5` |
| AUD-BE-12 | DATA | MEDIUM | `updateVariantStock` sends restock alert emails non-atomically | CONFIRMED | `Backend/Controllers/productController.js:613-637` |
| AUD-BE-13 | PERFORMANCE | LOW | `updateVariantStock` awaits restock email fan-out inline in HTTP request | CONFIRMED | `Backend/Controllers/productController.js:536-565` |
| AUD-BE-14 | DATA | LOW | `orderController.js` assumes any `E11000` on Razorpay checkout is partial unique index | CONFIRMED | `Backend/Controllers/orderController.js:397` |
| AUD-BE-15 | DATA | LOW | `Backend/Models/index.js` omits `StockAlert` export | CONFIRMED | `Backend/Models/index.js` |
| AUD-BE-16 | DATA | LOW | Missing `Number.isInteger` schema validators on `stock`, `quantity`, `rating` | CONFIRMED | `Backend/Models/product.js`, `cart.js`, `order.js`, `review.js` |
| AUD-BE-17 | DATA | LOW | `Order.paymentDetails.razorpayPaymentId` lacks unique index on `Order` | CONFIRMED | `Backend/Models/order.js:107-110` |
| AUD-BE-18 | BUG | LOW | `adminUpdateContent` does not restrict arbitrary extra keys in `featuredSections` | CONFIRMED | `Backend/Controllers/storefrontController.js:258-262` |
| AUD-FE-01 | BUG | HIGH | `AdminDashboardPage` reads `averageOrderValue` instead of `avgOrderValue` (`₹0`) | CONFIRMED | `frontend/src/pages/admin/AdminDashboardPage.jsx:232` |
| AUD-FE-02 | BUG | HIGH | URL-prefilled coupon on `CheckoutPage` cannot be removed | CONFIRMED | `frontend/src/pages/CheckoutPage.jsx:146-153` |
| AUD-FE-03 | BUG | MEDIUM | Silent / unhandled promise rejections in cart, wishlist, and add-to-bag handlers | CONFIRMED | `CartDrawer.jsx`, `CartPage.jsx`, `WishlistPage.jsx`, `HomePage.jsx`, `ShopPage.jsx`, `ProductDetailPage.jsx` |
| AUD-FE-04 | BUG | MEDIUM | Storefront copy says "Free Shipping ₹999+" and hardcodes `₹999` vs `> threshold` rule | CONFIRMED | `HomePage.jsx`, `CartDrawer.jsx:10`, `ProductDetailPage.jsx:588` |
| AUD-FE-05 | BUG | MEDIUM | `PriceDisplay` fabricates fake MRP (~30% higher) and discount badge | CONFIRMED | `frontend/src/components/PriceDisplay.jsx:6-18` |
| AUD-FE-06 | BUG | MEDIUM | Corrupted URL (`width=1024mily`), third-party hotlinks, and `DUMMY_BESTSELLERS` fake fallback | CONFIRMED | `frontend/src/pages/HomePage.jsx:36-120,297-300` |
| AUD-FE-07 | BUG | MEDIUM | `ProductDetailPage`: network error as 404, review draft leak, error styled green | CONFIRMED | `frontend/src/pages/ProductDetailPage.jsx:63-74,107,576` |
| AUD-FE-08 | RELIABILITY | MEDIUM | `ErrorBoundary` inside providers / no route reset; `*` route renders `HomePage` | CONFIRMED | `frontend/src/App.jsx:108-115,390-396` |
| AUD-FE-09 | BUG | MEDIUM | Admin forms clear `isDirty` before `await onSubmit(...)` completes | CONFIRMED | `ProductForm.jsx`, `TaxonomyForm.jsx:89`, `CouponForm.jsx:142` |
| AUD-FE-10 | INCOMPLETE | MEDIUM | `CheckoutPage` missing Razorpay `payment.failed` event listener | CONFIRMED | `frontend/src/pages/CheckoutPage.jsx:294-335` |
| AUD-FE-11 | BUG | LOW | Wrong link (`/shop` vs `/atelier`), duplicate `Woody` query, `Tv` icon on `HomePage` | CONFIRMED | `frontend/src/pages/HomePage.jsx:122-129,960,1070` |
| AUD-FE-12 | BUG | LOW | Accessibility gaps in modals/pagination and missing hover image `onError` | CONFIRMED | `NotifyMeModal.jsx`, `CancelOrderModal.jsx`, `ShopPage.jsx:532,747` |
| AUD-FE-13 | PERFORMANCE | LOW | `CartSuggestions` refetches every drawer open; suspected unused `src/assets/` files | CONFIRMED | `frontend/src/components/CartSuggestions.jsx:18`, `frontend/src/assets/` |
| AUD-FE-14 | BUG | LOW | `CartContext` & `WishlistContext` can fire concurrent `logout()` on un-mapped 401 | CONFIRMED | `CartContext.jsx:30-37`, `WishlistContext.jsx:26-33` |
| AUD-DB-01 | DATA | HIGH | Missing MongoDB indexes across 7 models for active query paths | CONFIRMED | `Backend/Models/*.js` |
| AUD-DB-02 | RELIABILITY | MEDIUM | `config/db.js` lacks timeouts, pool config, retry, and lifecycle listeners | CONFIRMED | `Backend/config/db.js:1-13` |
| AUD-DB-03 | SECURITY | MEDIUM | `.gitignore` missing patterns for DB dumps/archives/`Backend/scripts/backups/*.json` | CONFIRMED | `.gitignore:1-34` |
| AUD-DB-04 | PERFORMANCE | MEDIUM | `$expr` on `paymentExpiresAt` prevents index range bounds | CONFIRMED | `Backend/workers/backgroundWorkers.js:38-43`, `paymentController.js:85-96` |
| AUD-DEP-01 | DEPLOYMENT | HIGH | No hosting platform config or SPA rewrite rule (`/* -> /index.html`) | CONFIRMED | Repository root / `frontend/` / `Backend/` |
| AUD-DEP-02 | DEPLOYMENT | HIGH | No automated full-DB backup or verified restore; Phase 5.4 Review 17 unapproved | CONFIRMED | `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md` |
| AUD-TEST-01 | ERROR | LOW | E2E mock uses `announcementBar.isActive` instead of `enabled` | CONFIRMED | `frontend/e2e/storefront-and-admin.spec.js:354` |
| AUD-DOC-01 | DOCUMENTATION | MEDIUM | `PHASE_5_4_DATABASE_INDEX_AUDIT.md` has 5 inaccuracies vs actual code | CONFIRMED | `PHASE_5_4_DATABASE_INDEX_AUDIT.md` |
| AUD-DOC-02 | DOCUMENTATION | INFO | Historical Phase 4/5 report contradictions (preset status, `REL-FE-01`, test counts) | CONFIRMED | `PHASE_4*`, `PHASE_5_*` reports |
| AUD-RISK-01 | RELIABILITY | MEDIUM | `validateEmailWithMx` external DNS lookup (6s timeout) may block legitimate forms | SUSPECTED | `Backend/utils/email.js:10-49` |
| AUD-RISK-02 | PERFORMANCE | LOW | In-memory `express-rate-limit` store not shared across multiple instances | SUSPECTED | `Backend/server.js` |
| AUD-RISK-03 | PERFORMANCE | LOW | Large Vite bundle (`658.04 kB`) and Lighthouse Performance `34` (Phase 3.1) | PREVIOUSLY REPORTED — NOT REVERIFIED | `frontend/dist/assets/` |
| AUD-RISK-04 | SECURITY | LOW | 2 moderate dev-dep vulns (`nodemon`/`minimatch`) from Phase 4 report | PREVIOUSLY REPORTED — NOT REVERIFIED | `Backend/package.json` |
| AUD-DEF-01 | INCOMPLETE | INFO | Dynamic pricing engine (intentionally deferred future feature) | CONFIRMED | Product roadmap |
| AUD-DEF-02 | INCOMPLETE | INFO | Scent Exchange (intentionally deferred future feature) | CONFIRMED | Product roadmap |
| AUD-EXT-01 | SECURITY | HIGH | Live Cloudinary preset 5 MB & allowed-format enforcement | NOT TESTED | Cloudinary Console / live upload |
| AUD-EXT-02 | DEPLOYMENT | HIGH | `RAZORPAY_WEBHOOK_SECRET` & live webhook/payment/refund verification | NOT TESTED | Razorpay Dashboard / API |
| AUD-EXT-03 | DEPLOYMENT | HIGH | Production Atlas cluster, TLS, Cloud Backup/PITR, real restore drill (`pwsh` 7.4+) | NOT TESTED | MongoDB Atlas / S3 |
| AUD-EXT-04 | DEPLOYMENT | MEDIUM | Live SMTP delivery, SPF/DKIM, and rendered email HTML verification | NOT TESTED | SMTP provider |
| AUD-EXT-05 | RELIABILITY | MEDIUM | Live HTTPS/TLS/HSTS termination & `X-Forwarded-For` proxy alignment | NOT TESTED | Hosting provider / CDN |

---

## Detailed Descriptions (High & Critical-Priority Confirmed Defects)

### AUD-BE-01 — `sanitizeMiddleware` `req.query` Sanitization Is a No-Op in Express 5
- **Category:** SECURITY | **Severity:** HIGH | **Status:** CONFIRMED
- **Location:** `Backend/Middleware/sanitizeMiddleware.js:31`
- **What / Why:** Express `5.3.0` (`node_modules/express/lib/request.js:231-243`) defines `req.query` as a getter that re-parses the query string into a **fresh object on every access**. Calling `sanitizeInPlace(req.query)` mutates a throwaway object.
- **Expected vs Actual:** Expected query parameters to be stripped of `$`/`.`/`__proto__` keys before reaching controllers. Actual: controllers receive unsanitized `req.query` (mitigated mostly by per-controller parsers, not by the middleware).
- **Impact:** Defense-in-depth bypass for any route reading `req.query` directly.
- **Suggested Correction Area:** Replace/wrap query parsing or expose a sanitized `req.sanitizedQuery` object read by controllers, plus add Express 5 integration tests.

### AUD-BE-02 — Order Confirmation Email Omits Discount
- **Category:** BUG | **Severity:** HIGH | **Status:** CONFIRMED
- **Location:** `Backend/services/emailService.js:122`
- **What / Why:** Template checks `order.discountAmount > 0`, but the `Order` schema field is `discount`.
- **Expected vs Actual:** Coupon orders should display the discount line item; actually, it is always omitted.
- **Impact:** Customer confusion and receipt mismatch on discounted orders.
- **Suggested Correction Area:** Reference `order.discount` and add email-HTML unit test.

### AUD-BE-03 — Cancellation Email Always Displays Refund Status `Pending`
- **Category:** BUG | **Severity:** HIGH | **Status:** CONFIRMED
- **Location:** `Backend/services/emailService.js:159`
- **What / Why:** Template reads `order.refundStatus || "Pending"`, but the schema stores it at `order.paymentDetails.refundStatus`.
- **Impact:** Customers receive inaccurate refund status in cancellation emails.
- **Suggested Correction Area:** Reference `order.paymentDetails?.refundStatus`.

### AUD-BE-04 — `getDashboardAnalytics` Inflates Revenue With Unpaid `Pending` Razorpay Orders
- **Category:** BUG | **Severity:** HIGH | **Status:** CONFIRMED
- **Location:** `Backend/Controllers/dashboardController.js:166-168`
- **What / Why:** `periodMatch` filters only `{ orderStatus: { $ne: "Cancelled" }, createdAt: { $gte: startDate } }`, omitting `paymentStatus` filtering (unlike `getDashboardStats`).
- **Impact:** Abandoned/unpaid Razorpay orders inflate revenue, order counts, top cities, hot products, and coupon metrics.
- **Suggested Correction Area:** Align `periodMatch` payment-status filter with `getDashboardStats`.

### AUD-BE-05 — `validateProductionEnv()` Omits Razorpay & SMTP Variables
- **Category:** DEPLOYMENT | **Severity:** HIGH | **Status:** CONFIRMED
- **Location:** `Backend/config/env.js:35-51`
- **What / Why:** Production startup validates DB, JWT, URLs, CORS, and Cloudinary, but skips `RAZORPAY_*` and `SMTP_*`/`EMAIL_FROM`.
- **Impact:** Server can boot in production with broken payments, webhooks, and password-reset/order emails.
- **Suggested Correction Area:** Validate Razorpay and SMTP variables in `validateProductionEnv()`.

### AUD-FE-01 — Admin Dashboard AOV Always Renders `₹0`
- **Category:** BUG | **Severity:** HIGH | **Status:** CONFIRMED
- **Location:** `frontend/src/pages/admin/AdminDashboardPage.jsx:232` vs `Backend/Controllers/dashboardController.js:331-336`
- **What / Why:** Backend returns `summary.avgOrderValue`, while `AdminDashboardPage.jsx` reads `analytics?.summary?.averageOrderValue || 0`.
- **Impact:** Misleading business metric on the main admin dashboard.
- **Suggested Correction Area:** Read `avgOrderValue` in `AdminDashboardPage.jsx`.

### AUD-FE-02 — URL-Prefilled Coupon Cannot Be Removed on Checkout
- **Category:** BUG | **Severity:** HIGH | **Status:** CONFIRMED
- **Location:** `frontend/src/pages/CheckoutPage.jsx:146-153`
- **What / Why:** `useEffect` watches `appliedCoupon`; removing the coupon sets it to `null`, triggering the effect to immediately re-validate and re-apply `searchParams.get("coupon")`.
- **Impact:** Customers arriving via `?coupon=CODE` cannot remove that coupon at checkout.
- **Suggested Correction Area:** Track whether auto-application was already attempted/dismissed (e.g. via a ref or removing `appliedCoupon` from deps).

### AUD-DB-01 — Missing MongoDB Indexes on Active Query Paths
- **Category:** DATA | **Severity:** HIGH | **Status:** CONFIRMED
- **Location:** `Backend/Models/order.js`, `product.js`, `user.js`, `review.js`, `contactMessage.js`, `newsletterSubscriber.js`, `coupon.js`
- **What / Why:** Active list/filter/sort/webhook/reconciliation queries lack matching indexes (detailed in `AURELIA_MASTER_PROJECT_AUDIT.md` and `Database & Models Auditor` findings).
- **Impact:** Full collection scans and degraded latency/Atlas CPU as data grows.
- **Suggested Correction Area:** Add verified compound indexes aligned with exact query filters and sort orders (correcting `PHASE_5_4_DATABASE_INDEX_AUDIT.md` first).

### AUD-DEP-01 — No Hosting Configuration or SPA Rewrite Rule
- **Category:** DEPLOYMENT | **Severity:** HIGH | **Status:** CONFIRMED
- **Location:** Repository root, `frontend/`, `Backend/`
- **What / Why:** No `vercel.json`, `netlify.toml`, `render.yaml`, `Procfile`, or `Dockerfile` exists, and no `/* -> /index.html` rewrite rule is configured for React Router `BrowserRouter`.
- **Impact:** Direct hits or refreshes on `/shop`, `/product/:slug`, `/orders`, or `/admin/*` return HTTP 404 on static hosts.
- **Suggested Correction Area:** Choose hosting platform(s) and add deployment + SPA rewrite configuration.

### AUD-DEP-02 — No Automated Full-DB Backup or Verified Restore Drill
- **Category:** DEPLOYMENT | **Severity:** HIGH | **Status:** CONFIRMED
- **Location:** `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md`
- **What / Why:** Current verified RPO/RTO is none. Review 17 runbook passed static/mocked checks only (PS 5.1 vs target `pwsh` 7.4+) and is not approved.
- **Impact:** Risk of unrecoverable data loss in production.
- **Suggested Correction Area:** Independently review Phase 5.4 Review 17, enable Atlas M10+ Cloud Backup/PITR, and execute an isolated restore drill.

*(All MEDIUM, LOW, INFO, SUSPECTED, DEFERRED, and NOT TESTED entries are indexed in the Summary Table above and detailed in `AURELIA_MASTER_PROJECT_AUDIT.md`.)*
