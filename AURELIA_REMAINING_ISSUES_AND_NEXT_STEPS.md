# Aurelia — Remaining Issues & Next Steps (`AURELIA_REMAINING_ISSUES_AND_NEXT_STEPS.md`)

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa` (`HEAD`: `ba28e4f`)  
**Date:** 2026-12-28

Cross-references issue IDs from [AURELIA_MASTER_ISSUE_REGISTER.md](file:///e:/fragrance-store/AURELIA_MASTER_ISSUE_REGISTER.md) and change IDs from [AURELIA_POST_CLAUDE_CHANGE_REPORT.md](file:///e:/fragrance-store/AURELIA_POST_CLAUDE_CHANGE_REPORT.md).

---

## 1. Phase-Wise Project Status

| Phase | Scope | Previous Status | Current Assessment | Remaining Work |
|---|---|---|---|---|
| Phase 1–3.1 | Initial QA & frontend | Completed (with remediations) | Mostly intact; minor storefront bugs open | Fix `AUD-FE-03`, `04`, `06`, `07`, `08`, `09`, `11`, `12` |
| Phase 4 | Security | Remediated (Cloudinary pending) | **Re-verification needed** on `req.query` sanitization | Fix `AUD-BE-01` (Express 5 `req.query` no-op); verify `AUD-EXT-01` |
| Phase 5.1 | Production configuration | Remediated | **Improved** (`AUD-BE-05` fixed in `ba28e4f`) | Provision real prod env vars (`AUD-EXT-02`–`05`) |
| Phase 5.2 | Reliability | Remediated (Groups 1–3) | Mostly intact | Fix `AUD-BE-10`, `AUD-DB-02`, `AUD-FE-08` |
| Phase 5.3A | E2E infrastructure | Approved & verified | Intact (`TEST_MONGO_URI !== MONGO_URI`) | None |
| Phase 5.3B | Customer E2E | Passed (8/8) | **Needs re-run** after `CheckoutPage` / `PriceDisplay` edits | Re-run `customer-journeys.spec.js` |
| Phase 5.3C | Admin/security E2E | Passed (8/8) | **Needs re-run** after `AdminDashboard`/`AdminAnalytics` edits | Re-run `admin-and-security.spec.js`; fix `AUD-TEST-01` |
| Phase 5.4 | Database & backup | Drafted through Review 17 | **Not approved** (static/mock only) | Independent review of Review 17, fix `AUD-DOC-01`, `AUD-DB-01`, remove tracked backup file if desired, real Atlas backup + restore drill |
| Phase 5.5 | Performance | Not started | **Pending** | Bundle optimization, image optimization, Lighthouse re-run, DB indexes (`AUD-DB-01`, `AUD-DB-04`) |
| Phase 5.6 | Final production readiness | Not started | **Blocked** | Hosting config + SPA rewrite (`AUD-DEP-01`), live Cloudinary/Razorpay/SMTP/Atlas verification |

---

## 2. Issues Resolved Since the Master Audit (`a2cb798`)

- `AUD-BE-02` — Order confirmation email uses `order.discount` (`299b260`, mocked verified).
- `AUD-BE-03` — Cancellation email uses `order.paymentDetails?.refundStatus` + accurate `Paid`/`Refunded`/`Failed` wording (`299b260`, mocked verified).
- `AUD-BE-04` — `getDashboardAnalytics` applies Option A across all 7 aggregations; labels updated (`dddb8f0`, mocked verified).
- `AUD-BE-05` — `validateProductionEnv()` requires Razorpay & SMTP vars (`ba28e4f`, verified).
- `AUD-FE-01` — `AdminDashboardPage` reads `avgOrderValue` (`299b260`, unit verified).
- `AUD-FE-02` — `?coupon=CODE` auto-applies once & stays removed (`ba28e4f`, unit verified).
- `AUD-FE-05` — Fake MRP removed from `PriceDisplay.jsx` (`ba28e4f`, unit verified).
- `AUD-FE-10` — Razorpay `payment.failed` handler added (`ba28e4f`, unit verified).
- `AUD-DB-03` — `.gitignore` rules added (`ba28e4f`); **note:** existing tracked file `Backend/scripts/backups/taxonomy-backup-2026-12-14T06-07-24-314Z.json` still needs `git rm --cached` if you want it untracked.

---

## 3. Consolidated Remaining Open Issues

### High Priority (Confirmed Bugs / Blockers)
- **`AUD-BE-01` (SECURITY | CONFIRMED BUG):** `Backend/Middleware/sanitizeMiddleware.js:31` `sanitizeInPlace(req.query)` is a no-op in Express `5.3.0`.
- **`AUD-DB-01` (DATA | CONFIRMED):** Missing MongoDB indexes across 7 models (`Order`, `Product`, `User`, `Review`, `ContactMessage`, `NewsletterSubscriber`, `Coupon`).
- **`AUD-DEP-01` (DEPLOYMENT | CONFIRMED):** No hosting configuration (`vercel.json`/`render.yaml`/`Dockerfile`/`Procfile`) or SPA fallback rewrite (`/* -> /index.html`).
- **`AUD-DEP-02` (DEPLOYMENT | CONFIRMED):** No automated full-DB backup or verified restore drill; Phase 5.4 Review 17 runbook is mock-verified only and not yet approved.

### Medium Priority (Confirmed Bugs / Risks / Docs)
- `AUD-BE-06` — `forgotPassword` SMTP timing side-channel & HTTP `500` on SMTP failure (`authController.js:262-286`).
- `AUD-BE-07` — `subscribeNewsletter` awaits SMTP after DB upsert (`storefrontController.js:508-526`).
- `AUD-BE-08` — Invalid boolean query params coerced to `false` (`couponController.js`, `reviewController.js`, `storefrontController.js`).
- `AUD-BE-09` — `updateProduct` skips `category`/`collections` existence checks (`productController.js:441-443`).
- `AUD-BE-10` — Workers skip `isStopped` inside batch loops; shutdown doesn't await in-flight jobs (`backgroundWorkers.js`, `server.js`).
- `AUD-BE-11` — `isRetryableTransactionError` retries non-transient `E11000` errors (`utils/transaction.js:5`).
- `AUD-BE-12` — Non-atomic restock alert email sending (`productController.js:613-637`).
- `AUD-FE-03` — Silent/unhandled promise rejections in cart, wishlist, and add-to-bag handlers.
- `AUD-FE-04` — Storefront copy says `"Free Shipping ₹999+"` and hardcodes `₹999` vs `> threshold` rule.
- `AUD-FE-06` — `HomePage` corrupted `width=1024mily` URL, third-party hotlinks, and `DUMMY_BESTSELLERS` fallback.
- `AUD-FE-07` — `ProductDetailPage` treats network/5xx as 404, leaks review draft across slugs, styles error green.
- `AUD-FE-08` — `ErrorBoundary` inside providers / no route reset; `*` route renders `HomePage` instead of 404.
- `AUD-FE-09` — Admin forms clear `isDirty` before `await onSubmit(...)` completes.
- `AUD-DB-02` — `config/db.js` lacks timeouts, pool size, retry, and lifecycle listeners.
- `AUD-DB-04` — `$expr` on `paymentExpiresAt` prevents range bounds on expiry index.
- `AUD-DOC-01` — `PHASE_5_4_DATABASE_INDEX_AUDIT.md` has 5 field/function/index inaccuracies vs source code.
- `AUD-RISK-01` (SUSPECTED) — `validateEmailWithMx` external DNS lookup (6s timeout) may block legitimate forms.

### Low / Info Priority
- `AUD-BE-13` (inline restock emails), `AUD-BE-14` (`11000` assumption on Razorpay checkout), `AUD-BE-15` (`StockAlert` omitted from `Models/index.js`), `AUD-BE-16` (missing `Number.isInteger` validators), `AUD-BE-17` (no unique index on `Order.paymentDetails.razorpayPaymentId`), `AUD-BE-18` (extra keys on `featuredSections`), `AUD-FE-11` (`HomePage` link/icon issues), `AUD-FE-12` (a11y & hover `onError`), `AUD-FE-13` (`CartSuggestions` refetch / unused `src/assets/`), `AUD-FE-14` (concurrent `logout()` on unmapped 401), `AUD-TEST-01` (E2E mock `isActive` vs `enabled`), `AUD-RISK-02` (in-memory rate limiter), `AUD-RISK-03` (643 kB main bundle / Lighthouse `34` unreverified), `AUD-RISK-04` (2 moderate `nodemon`/`minimatch` dev-dep vulns unreverified), `AUD-DOC-02` (stale historical reports).

### Intentionally Deferred (Not Defects)
- `AUD-DEF-01` — Dynamic pricing engine.
- `AUD-DEF-02` — Scent Exchange.

### External Verification Pending (`NOT TESTED`)
- `AUD-EXT-01` (HIGH) — Live Cloudinary `5 MB` preset & allowed-format enforcement.
- `AUD-EXT-02` (HIGH) — `RAZORPAY_WEBHOOK_SECRET` + live webhook/payment/refund verification.
- `AUD-EXT-03` (HIGH) — Dedicated production MongoDB Atlas cluster, automated backups/PITR, real restore drill (`pwsh` 7.4+).
- `AUD-EXT-04` (MEDIUM) — Live SMTP delivery, SPF/DKIM, email rendering.
- `AUD-EXT-05` (MEDIUM) — Live HTTPS/TLS/HSTS termination & proxy header alignment.

---

## 4. Recommended Order of Future Work

1. **Fix `AUD-BE-01`** (Express 5 `req.query` sanitization) + re-run Playwright E2E (`5.3B` & `5.3C`) and frontend production build (`npm run build`).
2. **Database & Reliability batch:** `AUD-DB-01` (correct `AUD-DOC-01` first), `AUD-DB-02`, `AUD-BE-09`, `AUD-BE-10`, `AUD-BE-11`, `AUD-BE-12`.
3. **Remaining UX & Form fixes:** `AUD-FE-03`, `AUD-FE-04`, `AUD-FE-06`, `AUD-FE-07`, `AUD-FE-08`, `AUD-FE-09`, `AUD-BE-06`, `AUD-BE-07`, `AUD-BE-08`.
4. **Phase 5.4 closure & Phase 5.5 performance:** Review/approve Phase 5.4 Review 17, decide whether to untrack `Backend/scripts/backups/taxonomy-backup-2026-12-14T06-07-24-314Z.json`, optimize bundle/images, re-run Lighthouse.
5. **Phase 5.6 deployment readiness:** Add hosting config + SPA rewrite (`AUD-DEP-01`), provision Atlas/Cloudinary/Razorpay/SMTP prod vars, execute live checks (`AUD-EXT-01`–`05`).
