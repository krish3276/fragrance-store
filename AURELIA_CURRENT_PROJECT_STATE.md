# Aurelia — Current Project State (`AURELIA_CURRENT_PROJECT_STATE.md`)

**Project:** Aurelia — Maison de Parfum  
**Repository:** `E:\fragrance-store`  
**Branch:** `testing/full-project-qa`  
**Assessment Date:** 2026-12-28  
**Mode:** Read-Only Inspection & Documentation (no source code, DB, env, or Git state modified)

---

## 1. Current Git Status

- **Current branch:** `testing/full-project-qa`
- **Tracking branch:** `origin/testing/full-project-qa` (`0` ahead, `0` behind at last local fetch state)
- **Remote:** `origin` → `https://github.com/krish3276/fragrance-store.git`
- **Current commit (`HEAD`):** `ba28e4f` (`2026-12-28 14:29:39 +0530`)
- **Latest commit message:** `fix: handle payment failure, validate prod env, ignore backups`
- **Working tree:** **Clean** (`0` staged, `0` unstaged, `0` modified, `0` deleted, `0` renamed, `0` untracked files)
- **Diff from `HEAD`:** Empty (`git diff --stat`, `git diff --name-status`, `git diff --cached --stat` all empty)
- **Commits since previous Phase 5.3C baseline (`4332019`):**
  1. `299b260` — `fix: correct dashboard AOV, awaiting-dispatch filter, and order email fields`
  2. `a2cb798` — `docs: add master project audit and Phase 5.4 backup runbook revisions (Reviews 10-17)`
  3. `dddb8f0` — `fix(analytics): exclude unpaid Razorpay orders from placed-sales metrics (AUD-BE-04)`
  4. `ba28e4f` — `fix: handle payment failure, validate prod env, ignore backups`
- **Committed & pushed:** All commits above are committed on `testing/full-project-qa`, and `git rev-list --left-right --count HEAD...origin/testing/full-project-qa` returned `0	0` (matching the remote-tracking branch; no `git fetch` was run in this read-only inspection).

---

## 2. Current Application Condition

### Frontend (`frontend/`)
- **Startup & Build:** React `19.3.1` + Vite `8.4.0` + Tailwind CSS `4.3.5` + React Router `7.18.7`. `vite.config.js` blocks production builds without a valid non-localhost `VITE_API_URL`.
- **Routing & Error Handling:** Lazy-loaded secondary customer pages and all admin pages with `Suspense`. `<ErrorBoundary>` is still mounted inside `Auth`/`Cart`/`Wishlist` providers without route-change reset; catch-all `*` renders `<HomePage />` instead of a 404 page (`AUD-FE-08`).
- **Auth & API:** `api/api.js` enforces 20s timeout, Bearer header, and dispatches `aurelia:auth-expired` on token-invalidation 401s. `AuthContext`, `CartContext`, and `WishlistContext` handle hydration and logout (minor concurrent-logout edge case on unmapped 401s: `AUD-FE-14`).
- **Storefront & Checkout:**
  - **Fixed since audit:** Fake MRP strikethrough removed (`PriceDisplay.jsx`, `AUD-FE-05`); URL `?coupon=CODE` auto-apply fixed to fire once and stay removed (`CheckoutPage.jsx`, `AUD-FE-02`); Razorpay `payment.failed` handler added without cancelling order or clearing cart (`CheckoutPage.jsx`, `AUD-FE-10`).
  - **Remaining issues:** Silent/unhandled promise rejections in cart/wishlist/add-to-bag (`AUD-FE-03`), hardcoded `"Free Shipping ₹999+"` copy vs `> ₹999` rule (`AUD-FE-04`), `HomePage` corrupted `width=1024mily` URL / hotlinks / `DUMMY_BESTSELLERS` fallback (`AUD-FE-06`), `ProductDetailPage` error/draft/styling bugs (`AUD-FE-07`), links/icons (`AUD-FE-11`), accessibility gaps (`AUD-FE-12`).
- **Admin:**
  - **Fixed since audit:** Dashboard AOV reads `summary.avgOrderValue` (`AUD-FE-01`); awaiting-dispatch count and `"Dispatch"` link use unified rule excluding unpaid Razorpay `Pending` orders; analytics labels updated to `Placed Sales` / `active orders (COD + Paid)` (`AUD-BE-04`).
  - **Remaining issues:** Admin forms (`ProductForm`, `TaxonomyForm`, `CouponForm`) clear `isDirty` before `await onSubmit(...)` completes (`AUD-FE-09`); no failed-refund dashboard alert or `refundStatus=Failed` filter on `AdminOrdersPage`.

### Backend (`Backend/`)
- **Startup, Shutdown & Health:** Express `5.3.0` + Mongoose `9.13.1`. `GET /health` returns `200`/`503` based on `readyState`. Graceful shutdown handles `SIGTERM`, `SIGINT`, `unhandledRejection`, `uncaughtException` (10s force-exit timer), though in-flight worker iterations are not awaited (`AUD-BE-10`).
- **Env Validation:** `validateProductionEnv()` now requires `MONGO_URI`, `JWT_SECRET`, `FRONTEND_URL`, `CORS_ORIGINS`, `CLOUDINARY_*`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` in production (never printing values), while bypassing in `development`/`test` (`AUD-BE-05` fixed).
- **Email Templates:** Confirmation email now uses `order.discount` (`AUD-BE-02` fixed); cancellation email now uses `order.paymentDetails?.refundStatus`, distinguishes `"Paid"` (`is being processed`), `"Refunded"`/`"Processed"` (`has been processed`), and `"Failed"` (asks customer to contact support with order number — `AUD-BE-03` fixed).
- **Analytics:** `getDashboardAnalytics` now applies Option A (`orderStatus !== "Cancelled"` AND (`paymentMethod === "COD"` OR `paymentStatus === "Paid"`)) to all 7 `Order.aggregate` pipelines including `customerOrderStats` (`AUD-BE-04` fixed). `getDashboardStats` adds `ordersAwaitingDispatch`.
- **Auth, RBAC, Security:** Constant-time login with dummy bcrypt hash, `tokenVersion` revocation, single-use hashed reset tokens, strict `/api/admin/*` RBAC, IDOR checks, Helmet, CORS allowlist, raw-body Razorpay webhook HMAC verification, `publicFormLimiter` (`5 req / 15m`) on `/contact`, newsletter, and stock alerts. **Confirmed open security defect:** `sanitizeMiddleware.js` `req.query` sanitization is a no-op in Express 5 (`AUD-BE-01`).
- **Core Commerce:** Atomic transactional checkout, integer paise pricing, coupon limits, selective cart clearing, idempotent webhook queue (`processingAttemptId` lease fencing), refund retries, and signed Cloudinary upload signatures remain intact.

### Database (`Backend/Models/` & `Backend/config/db.js`)
- 18 Mongoose models (`StockAlert` omitted from `Models/index.js` barrel export: `AUD-BE-15`).
- `select: false` protects `User.password`, reset tokens, `Order.paymentDetails.razorpaySignature`, `creationAttemptId`, and `NewsletterSubscriber.unsubscribeTokenHash`.
- **Open issues:** Missing indexes across 7 models (`AUD-DB-01`), `config/db.js` lacks timeouts/pool size/retry/lifecycle listeners (`AUD-DB-02`), `$expr` on `paymentExpiresAt` prevents range bounds (`AUD-DB-04`), non-transient `11000` retried in `transaction.js` (`AUD-BE-11`), missing `Number.isInteger` validators (`AUD-BE-16`), no unique index on `Order.paymentDetails.razorpayPaymentId` (`AUD-BE-17`).
- **Tracked backup file:** `.gitignore` now excludes `*.archive`, `*.archive.gz`, `*.bson`, `*.dump`, `*.gz`, and `Backend/scripts/backups/` (`AUD-DB-03` rule added), but **`Backend/scripts/backups/taxonomy-backup-2026-12-14T06-07-24-314Z.json`** remains tracked in Git history.

---

## 3. Test & Build Status

| Check | Result | Details |
|---|---|---|
| Backend integration tests | **PASS** | `node --test tests/integration.test.js` (run on `ba28e4f` against isolated `perfume_store_test`): **28/28 passed, 17 suites, 0 failed, 0 skipped** (48.6s). SMTP deleted, `rzp_test_*` key, no live payment/upload calls. |
| Backend mocked unit tests | **PASS** | `node --test tests/envValidation.test.js tests/dashboardStats.test.js tests/emailService.test.js`: **9/9 passed, 4 suites, 0 failed, 0 skipped** (3.3s). 100% mocked (no DB, no SMTP). |
| Frontend tests (Vitest) | **PASS** | `npm test` (`vitest run`): **13/13 files, 29/29 tests passed, 0 failed** (22.5s). Non-fatal React `act(...)` warnings in `CheckoutPage.test.jsx`'s new Razorpay test. |
| Backend lint | **NOT RUN** | No lint script configured in `Backend/package.json`. |
| Frontend lint (ESLint) | **PASS** | `npm run lint` (`eslint .`): **0 errors, 0 warnings** (exit `0`). |
| Frontend production build | **NOT RUN** | Not re-run in this read-only inspection; inspected existing `frontend/dist/assets/` instead. |
| Playwright customer tests | **NOT RUN** | Not re-run after commits `299b260`–`ba28e4f` (must be re-run before release because `CheckoutPage.jsx` and `PriceDisplay.jsx` changed). |
| Playwright admin tests | **NOT RUN** | Not re-run after commits `299b260`–`ba28e4f` (last passed 8/8 in Phase 5.3C before `AdminDashboardPage`/`AdminAnalyticsPage` changes). |
| E2E database isolation | **VERIFIED** | `TEST_MONGO_URI` (`perfume_store_test`) differs from `MONGO_URI` (driver default `test`); `integration.test.js` and `startE2eServer.js` fail fast if missing or equal. |

---

## 4. External Dependencies & Performance Snapshot

- **Not yet verified against live services:** MongoDB Atlas production cluster + automated backups/PITR + real restore drill (`pwsh` 7.4+), Cloudinary `5 MB` preset enforcement, `RAZORPAY_WEBHOOK_SECRET` + live Razorpay webhooks/payments/refunds, live SMTP delivery (SPF/DKIM), hosting provider & SPA fallback rewrite, HTTPS/TLS/HSTS termination, domain/DNS, and monitoring/alerting.
- **Bundle & assets (`frontend/dist/assets/` inspected read-only):**
  - Main JS bundle: **`index-BXZUAJn4.js` — `643.23 kB`** (down slightly from `658.04 kB` cited in Phase 4).
  - Main CSS bundle: `index-Dq55DrQ1.css` — `82.93 kB`.
  - Largest static images: `atelier-craft-DIc9x9Sc.jpg` (`743.61 kB`), `discovery-set-Bod0iTlT.jpg` (`628.95 kB`), `auth-editorial-jBimTHcr.jpg` (`538.50 kB`), `hero-banner-BNmurWIn.jpg` (`503.55 kB`).
  - Phase 3.1 Lighthouse Performance score of `34` remains **unreverified** (Lighthouse was not re-run).
  - Phase 5.5 (Performance) has not been executed.
