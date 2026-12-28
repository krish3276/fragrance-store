# Aurelia — Complete Project Health Audit (`AURELIA_MASTER_PROJECT_AUDIT.md`)

**Project:** Aurelia — Maison de Parfum  
**Repository:** `E:\fragrance-store`  
**Branch:** `testing/full-project-qa`  
**Audit Date:** 2026-12-28  
**Mode:** Strictly Read-Only Audit (no source code, models, indexes, env files, or deployment configs modified)

---

## 1. Project Overview

Aurelia is a full-stack MERN e-commerce application for luxury fragrances:
- **Backend:** Node.js, Express `5.3.0`, Mongoose `9.13.1` (MongoDB), JWT + `bcryptjs`, Helmet, `express-rate-limit`, Razorpay SDK `2.9.8`, Cloudinary `2.11.0`, Nodemailer `10.6.5`.
- **Frontend:** React `19.3.1`, Vite `8.4.0`, React Router `7.18.7`, Tailwind CSS `4.3.5`, Axios `1.21.1`, Framer Motion `15.0.2`, Lucide React.
- **Testing:** Node built-in `node --test` (`Backend/tests/integration.test.js`), Vitest `5.1.2` (`frontend/src/test/`), Playwright `1.66.1` (`frontend/e2e/`).

## 2. Audit Scope & Methodology

1. **Direct source inspection** across `Backend/` (`server.js`, `config/`, `Middleware/`, `Models/`, `routes/`, `Controllers/`, `services/`, `utils/`, `workers/`, `scripts/`, `tests/`) and `frontend/` (`src/`, `e2e/`, configs).
2. **Safe non-mutating checks executed in this session:**
   - Frontend ESLint (`npm run lint`): **0 errors, 0 warnings**.
   - Frontend Vitest (`npm test`): **11/11 test files passed, 23/23 tests passed** (note: 3 non-fatal `happy-dom` `AbortError` teardown logs in `apiTimeout.test.jsx`).
   - Git status/history inspection (no mutations).
3. **Prior QA reports reviewed & cross-checked against actual code:** `PHASE_4_FINAL_SECURITY_REPORT.md`, `PHASE_5_1*`, `PHASE_5_2A*`, `PHASE_5_2B*`, `PHASE_5_3C*`, `PHASE_5_4*`, `CLOUDINARY_UPLOAD_PRESET_SETUP.md`.
4. **Intentionally NOT executed** (safety rules): Backend integration tests (would mutate DB if run without verified isolation setup in this turn), Playwright E2E, live Razorpay/Cloudinary/SMTP/Atlas calls, `mongodump`/`mongorestore`, `dropDatabase()`, and real backup/restore commands. `Backend/.env` secret values were never read or printed.

---

## 3. Overall Project Condition

Aurelia has **strong core engineering** in several high-risk areas — atomic transactional checkout/stock deduction, coupon concurrency guards, HMAC-verified Razorpay webhooks with lease-fenced durable queues, constant-time login timing protection, `tokenVersion` invalidation, `select: false` secret-field protection, graceful shutdown, and isolated E2E test infrastructure.

However, **this audit uncovered multiple real, confirmed defects in actual source code** that were missed by prior phase audits — including an Express 5 `req.query` sanitization no-op, broken email templates, inflated analytics revenue, a broken admin dashboard KPI (`₹0` AOV), an unremovable URL-prefilled coupon, fabricated MRP strikethrough pricing, silent cart/wishlist failures, missing DB indexes, missing production env validation for Razorpay/SMTP, and unprovisioned hosting/backups.

**Bottom line:** Aurelia is **NOT ready for a real customer-facing production launch today.**

---

## 4. Findings Grouped by Category

### A. Confirmed Actual Defects (41 items across BUG, SECURITY, DATA, RELIABILITY, PERFORMANCE, DEPLOYMENT, INCOMPLETE, ERROR, DOCUMENTATION)

#### Backend & Express 5
- **`AUD-BE-01` (HIGH | SECURITY | CONFIRMED):** `Backend/Middleware/sanitizeMiddleware.js:31` calls `sanitizeInPlace(req.query)`. Verified directly in `node_modules/express/lib/request.js:231-243`: Express 5 defines `req.query` as a getter returning a **new object on every read**, so sanitizing it mutates a discarded object and provides zero protection for `req.query`.
- **`AUD-BE-02` (HIGH | BUG | CONFIRMED):** `Backend/services/emailService.js:122` reads `order.discountAmount`, whereas the `Order` schema field is `discount`. Order confirmation emails never show the discount line item.
- **`AUD-BE-03` (HIGH | BUG | CONFIRMED):** `Backend/services/emailService.js:159` reads `order.refundStatus`, whereas the schema stores `order.paymentDetails.refundStatus`. Cancellation emails for paid orders always show `(Pending)`.
- **`AUD-BE-04` (HIGH | BUG | CONFIRMED):** `Backend/Controllers/dashboardController.js:166-168` (`getDashboardAnalytics`) matches `{ orderStatus: { $ne: "Cancelled" }, createdAt: { $gte: startDate } }`, including unpaid/abandoned `Pending` Razorpay orders in revenue and KPIs (unlike `getDashboardStats`).
- **`AUD-BE-05` (HIGH | DEPLOYMENT | CONFIRMED):** `Backend/config/env.js:35-51` (`validateProductionEnv`) checks `MONGO_URI`, `JWT_SECRET`, `FRONTEND_URL`, `CORS_ORIGINS`, and `CLOUDINARY_*`, but omits `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `SMTP_*` / `EMAIL_FROM`.
- **`AUD-BE-06` (MEDIUM | SECURITY | CONFIRMED):** `Backend/Controllers/authController.js:262-286` (`forgotPassword`) awaits `sendEmail(...)` only when an active user exists, creating a timing side-channel and returning HTTP `500` if SMTP fails.
- **`AUD-BE-07` (MEDIUM | BUG | CONFIRMED):** `Backend/Controllers/storefrontController.js:508-526` (`subscribeNewsletter`) awaits `sendEmail(...)` after DB upsert, returning HTTP `500` even though the user is already subscribed.
- **`AUD-BE-08` (MEDIUM | BUG | CONFIRMED):** `couponController.js:206-207`, `reviewController.js:306`, and `storefrontController.js:567` coerce invalid boolean query params to `false` via `=== "true"` instead of returning `400`.
- **`AUD-BE-09` (MEDIUM | DATA | CONFIRMED):** `Backend/Controllers/productController.js:441-443` (`updateProduct`) does not verify `category` or `collections` ObjectIds exist (unlike `createProduct`).
- **`AUD-BE-10` (MEDIUM | RELIABILITY | CONFIRMED):** `Backend/workers/backgroundWorkers.js:32-215` only checks `isStopped` at function entry, not inside loops; `server.js:171-183` closes the server/DB without awaiting in-flight worker iterations.
- **`AUD-BE-11` (MEDIUM | DATA | CONFIRMED):** `Backend/utils/transaction.js:5` treats `error.code === 11000` (DuplicateKeyError) as retryable, triggering unnecessary transaction retries (up to 9 attempts at checkout with `MAX_CHECKOUT_ATTEMPTS = 3`).
- **`AUD-BE-12` (MEDIUM | DATA | CONFIRMED):** `Backend/Controllers/productController.js:613-637` (`updateVariantStock`) sends restock alert emails without atomically claiming `status: "pending"`, risking duplicate emails under concurrent updates.
- **`AUD-BE-13` (LOW | PERFORMANCE | CONFIRMED):** `updateVariantStock` awaits restock email fan-out inline in the admin HTTP handler.
- **`AUD-BE-14` (LOW | DATA | CONFIRMED):** `Backend/Controllers/orderController.js:397` catches any `11000` on Razorpay checkout assuming it is the partial unique index without checking `keyPattern`/`keyValue`.
- **`AUD-BE-15` (LOW | DATA | CONFIRMED):** `Backend/Models/index.js` omits `StockAlert` export.
- **`AUD-BE-16` (LOW | DATA | CONFIRMED):** Missing `Number.isInteger` validators on `variantSchema.stock`, `cartItemSchema.quantity`, `orderItemSchema.quantity`, and `reviewSchema.rating`.
- **`AUD-BE-17` (LOW | DATA | CONFIRMED):** `Order.paymentDetails.razorpayPaymentId` has no unique index on `Order`.
- **`AUD-BE-18` (LOW | BUG | CONFIRMED):** `Backend/Controllers/storefrontController.js:258-262` (`adminUpdateContent`) allows arbitrary extra keys on `featuredSections`.

#### Frontend & Customer/Admin Journeys
- **`AUD-FE-01` (HIGH | BUG | CONFIRMED):** `frontend/src/pages/admin/AdminDashboardPage.jsx:232` reads `analytics?.summary?.averageOrderValue || 0`, but `Backend/Controllers/dashboardController.js:331-336` returns `avgOrderValue`. Dashboard AOV is always `₹0`.
- **`AUD-FE-02` (HIGH | BUG | CONFIRMED):** `frontend/src/pages/CheckoutPage.jsx:146-153` includes `appliedCoupon` in the `useEffect` dependency array; removing a URL-prefilled coupon immediately re-validates and re-applies it.
- **`AUD-FE-03` (MEDIUM | BUG | CONFIRMED):** Silent/unhandled promise rejections across `CartDrawer.jsx`, `CartPage.jsx`, `WishlistPage.jsx`, `HomePage.jsx`, `ShopPage.jsx`, and `ProductDetailPage.jsx`.
- **`AUD-FE-04` (MEDIUM | BUG | CONFIRMED):** Storefront copy (`HomePage.jsx`, `ProductDetailPage.jsx:588`, `CartDrawer.jsx:10`) hardcodes and advertises "Free Shipping ₹999+", contradicting the implemented `> threshold` (`> ₹999`) rule and dynamic `/settings`.
- **`AUD-FE-05` (MEDIUM | BUG | CONFIRMED):** `frontend/src/components/PriceDisplay.jsx:6-18` synthesizes a fake strikethrough MRP (~30% higher) and discount badge whenever `compareAtPrice` is absent.
- **`AUD-FE-06` (MEDIUM | BUG | CONFIRMED):** `frontend/src/pages/HomePage.jsx:41` contains corrupted query param `width=1024mily`, hotlinks third-party image URLs (`encrypted-tbn0.gstatic.com`, `m.media-amazon.com`, `assets.myntassets.com`, `luxaro.co.uk`, `plus.unsplash.com`), and falls back to `DUMMY_BESTSELLERS` fake products/reviews.
- **`AUD-FE-07` (MEDIUM | BUG | CONFIRMED):** `ProductDetailPage.jsx` treats network/5xx errors as 404 (`line 107`), leaks `reviewComment`/`reviewRating` across product navigation (`lines 63-74`), and styles error `bagFeedback` as green success (`line 576`).
- **`AUD-FE-08` (MEDIUM | RELIABILITY | CONFIRMED):** `App.jsx:108-115` mounts `<ErrorBoundary>` inside `Auth`/`Cart`/`Wishlist` providers without route-change reset (`key={pathname}`); catch-all `*` renders `<HomePage />` instead of a 404 page (`lines 390-396`).
- **`AUD-FE-09` (MEDIUM | BUG | CONFIRMED):** `ProductForm.jsx`, `TaxonomyForm.jsx:89`, and `CouponForm.jsx:142` clear `isDirty` before `await onSubmit(...)` completes.
- **`AUD-FE-10` (MEDIUM | INCOMPLETE | CONFIRMED):** `CheckoutPage.jsx:294-335` does not wire Razorpay's `payment.failed` event listener.
- **`AUD-FE-11` (LOW | BUG | CONFIRMED):** `HomePage.jsx` links "Read Our Craft Story →" to `/shop` instead of `/atelier` (`line 1070`), maps both `Oud` and `Sandalwood` to `Woody` (`lines 122-129`), and uses a `Tv` icon for "Handcrafted in India" (`line 960`).
- **`AUD-FE-12` (LOW | BUG | CONFIRMED):** Accessibility gaps in `NotifyMeModal`, `CancelOrderModal`, `ShopPage.jsx:747` (`aria-current="page"`), and missing `onError` on hover image (`ShopPage.jsx:532`).
- **`AUD-FE-13` (LOW | PERFORMANCE | CONFIRMED):** `CartSuggestions.jsx:18` refetches `GET /products?limit=12` every drawer open; suspected unused template assets in `frontend/src/assets/`.
- **`AUD-FE-14` (LOW | BUG | CONFIRMED):** `CartContext.jsx:30-37` and `WishlistContext.jsx:26-33` can fire concurrent `logout()` calls on un-mapped 401 codes.

#### Database, Deployment, Testing & Documentation
- **`AUD-DB-01` (HIGH | DATA | CONFIRMED):** Active queries lack supporting indexes across `Order` (refund reconciliation, webhook refund lookup, admin list/dashboard/analytics), `Product` (`collections`), `User` (`resetPasswordToken`, admin list), `Review` (`isApproved, rating, createdAt`), `ContactMessage` (zero custom indexes), `NewsletterSubscriber`, and `Coupon`.
- **`AUD-DB-02` (MEDIUM | RELIABILITY | CONFIRMED):** `Backend/config/db.js` lacks `serverSelectionTimeoutMS`, `socketTimeoutMS`, `connectTimeoutMS`, `maxPoolSize`, retry, and lifecycle listeners (`error`, `disconnected`, `reconnected`), exiting immediately on connect failure.
- **`AUD-DB-03` (MEDIUM | SECURITY | CONFIRMED):** `.gitignore` lacks ignore patterns for `*.archive`, `*.archive.gz`, `*.bson`, `*.gz`, and `Backend/scripts/backups/*.json` (where `taxonomy-backup-2026-12-14T06-07-24-314Z.json` exists).
- **`AUD-DB-04` (MEDIUM | PERFORMANCE | CONFIRMED):** `$expr` on `paymentExpiresAt` prevents MongoDB from using index range bounds on the expiry index.
- **`AUD-DEP-01` (HIGH | DEPLOYMENT | CONFIRMED):** No hosting config (`vercel.json`, `netlify.toml`, `render.yaml`, `Procfile`, `Dockerfile`) or SPA fallback rewrite rule (`/* -> /index.html`).
- **`AUD-DEP-02` (HIGH | DEPLOYMENT | CONFIRMED):** No automated full-DB backup or verified restore drill exists. Phase 5.4 Review 17 runbook (`PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md`) is mock-verified only (Windows PowerShell 5.1; targets `pwsh` 7.4+) and awaits independent approval.
- **`AUD-TEST-01` (LOW | ERROR | CONFIRMED):** `frontend/e2e/storefront-and-admin.spec.js:354` mocks `announcementBar.isActive` instead of `enabled`.
- **`AUD-DOC-01` (MEDIUM | DOCUMENTATION | CONFIRMED):** `PHASE_5_4_DATABASE_INDEX_AUDIT.md` contains 5 inaccuracies vs actual code (`anomalyKey` vs `anomalyId`, `key` vs `name`, `unsubscribeToken` vs `unsubscribeTokenHash`, `adminGetAllOrders` vs `adminListOrders`, `{ isApproved: 1, createdAt: -1 }` vs actual sort `{ rating: -1, createdAt: -1 }`).
- **`AUD-DOC-02` (INFO | DOCUMENTATION | CONFIRMED):** Contradictions across earlier Phase 4/5 reports (e.g., `CLOUDINARY_UPLOAD_PRESET` status, stale `REL-FE-01` status in `PHASE_5_2B` vs `PHASE_5_4`, stale test-count baselines).

### B. Potential / Suspected Risks (4 items)
- **`AUD-RISK-01` (MEDIUM | RELIABILITY | SUSPECTED):** `validateEmailWithMx` external DNS lookup (6s timeout) in `Backend/utils/email.js:10-49` may fail legitimate requests if outbound DNS is slow/blocked or domains use A-record fallback.
- **`AUD-RISK-02` (LOW | PERFORMANCE | SUSPECTED):** `express-rate-limit` in-memory store does not coordinate across multiple instances.
- **`AUD-RISK-03` (LOW | PERFORMANCE | PREVIOUSLY REPORTED — NOT REVERIFIED):** Large Vite main chunk (`658.04 kB` / `199.98 kB` gzip) and Phase 3.1 Lighthouse Performance score `34`.
- **`AUD-RISK-04` (LOW | SECURITY | PREVIOUSLY REPORTED — NOT REVERIFIED):** 2 moderate vulnerabilities in dev dependency `nodemon`/`minimatch` (Phase 4 report).

### C. Intentionally Deferred / Future Features (Not Defects)
- **`AUD-DEF-01` (INFO | INCOMPLETE):** Dynamic pricing engine (future concept).
- **`AUD-DEF-02` (INFO | INCOMPLETE):** Scent Exchange (future concept).

### D. External Verification Pending / Not Tested
- **`AUD-EXT-01` (HIGH | SECURITY | NOT TESTED):** Live Cloudinary preset 5 MB & allowed-format enforcement.
- **`AUD-EXT-02` (HIGH | DEPLOYMENT | NOT TESTED):** `RAZORPAY_WEBHOOK_SECRET` configuration, live webhook reconciliation, and Razorpay test/live checkout & refunds.
- **`AUD-EXT-03` (HIGH | DEPLOYMENT | NOT TESTED):** Dedicated production MongoDB Atlas cluster, TLS, IP allowlist, Cloud Backup/PITR, and real restore drill (`pwsh` 7.4+).
- **`AUD-EXT-04` (MEDIUM | DEPLOYMENT | NOT TESTED):** Live SMTP email delivery, sending limits, SPF/DKIM, and rendered HTML check.
- **`AUD-EXT-05` (MEDIUM | RELIABILITY | NOT TESTED):** Live HTTPS/TLS/HSTS termination and `X-Forwarded-For` proxy setup.

---

## 5. Testing Limitations

- **Not run in this audit:** Backend integration suite (`Backend/tests/integration.test.js`), Playwright E2E suite, production Vite build (`npm run build`), `npm audit`, Lighthouse, and any live external API calls.
- **Confirmed test coverage gaps:** No test catches Express 5 `req.query` sanitization no-op, email template field mismatches, `getDashboardAnalytics` unpaid-order inflation, URL-prefilled coupon removal, exact `₹999` E2E boundary, forgot/reset password E2E, account/address CRUD E2E, review photo upload E2E, or `AdminCustomers`/`AdminReviews`/`AdminSettings` E2E.
