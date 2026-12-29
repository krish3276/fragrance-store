# Aurelia — Audit & Verification Gaps (`AURELIA_AUDIT_GAPS.md`)

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa` (`HEAD`: `ba28e4f`)  
**Date:** 2026-12-28 (Post-Review Corrected Edition)

> [!NOTE]
> Items below are **verification gaps, evidence prerequisites, and external unknowns** — not confirmed application bugs.

---

## 1. Evidence Prerequisites Before Database Changes
- **`explain("executionStats")` for newly discovered index candidates (`AUD-DB-01`):** Only the 5 previously proposed Phase 5.4 indexes have `COLLSCAN` evidence on `perfume_store_test` (with `Review`'s sort order reconciled). The newly discovered candidates (`Order` refund/analytics, `User` admin list, `Review` admin list, `Coupon`, `NewsletterSubscriber`, `ContactMessage`) require query-plan evidence before any index is created.
- **Duplicate/null/empty `razorpayPaymentId` inspection (`AUD-BE-17`):** Existing database records must be inspected (read-only) before creating a partial unique index on `Order.paymentDetails.razorpayPaymentId`.
- **Sensitivity inspection of tracked backup (`AUD-DB-03`):** `Backend/scripts/backups/taxonomy-backup-2026-12-14T06-07-24-314Z.json` must be inspected for sensitive/customer/credential content before deciding whether to untrack it.
- **Workload/hosting baseline (`AUD-DB-02`):** Pool size and retry tuning cannot be responsibly chosen without target traffic and hosting tier data.
- **Bundle inclusion check (`AUD-FE-13b`):** Confirm via Vite build stats whether the 7 unused `src/assets/` files affect bundle output (expected excluded by tree-shaking / unimported ES modules).

## 2. Automated Tests Not Executed in This Reconciliation
- **Playwright E2E (`customer-journeys.spec.js` & `admin-and-security.spec.js`):** Not re-run after commits `299b260`–`ba28e4f`.
- **Frontend production build (`npm run build`):** Not re-run in this read-only correction pass.
- **Lighthouse / Core Web Vitals (`AUD-RISK-03`):** Phase 3.1 score of `34` has not been re-measured.
- **`npm audit` (`AUD-RISK-04`):** Phase 4 reported 2 moderate dev-dep vulnerabilities (`nodemon`/`minimatch`); not re-run.
- **Backend lint:** No lint script exists in `Backend/package.json`.

## 3. Missing Regression Test Coverage (Not Bugs)
- Express 5 `req.query` operator sanitization end-to-end assertion (`AUD-BE-01`).
- `forgotPassword` uniform response, async `.catch()` handling, and timing considerations (`AUD-BE-06`).
- `subscribeNewsletter` non-blocking SMTP failure handling (`AUD-BE-07`).
- Invalid boolean query params (`isActive`, `isApproved`, `isSubscribed`) (`AUD-BE-08`).
- `updateProduct` nonexistent `category`/`collections` rejection (`AUD-BE-09`).
- `updateVariantStock` atomic claim lifecycle, stale-`notifying` recovery, and duplicate prevention (`AUD-BE-12`/`13`).
- `runInTransaction` non-retry on `E11000` (`AUD-BE-11`) & scoped Razorpay `11000` catch (`AUD-BE-14`).
- `ProductForm` / `TaxonomyForm` / `CouponForm` `isDirty` preservation on failed submit (`AUD-FE-09`).
- `CartPage` / `CartDrawer` exact `₹999` post-discount shipping unlock indicator (`AUD-FE-04`).
- `ProductDetailPage` 5xx error vs 404, review draft reset, and error styling (`AUD-FE-07`).
- `validateEmailWithMx` transient DNS failure/timeout handling (`AUD-RISK-01`).
- E2E coverage for `ForgotPassword`/`ResetPassword`, `AccountPage` address/password CRUD, `ContactPage`, `AdminCustomers`/`AdminReviews`/`AdminSettings`, and review photo upload.

## 4. External Service & Infrastructure Gaps
- **`AUD-EXT-01` — Cloudinary:** Live `CLOUDINARY_UPLOAD_PRESET` 5 MB & allowed-format enforcement unverified.
- **`AUD-EXT-02` — Razorpay:** Live `rzp_live_*` cutover, `RAZORPAY_WEBHOOK_SECRET` provisioning, webhook delivery, and live refund/modal retry flows unverified.
- **`AUD-EXT-03` — MongoDB Atlas:** Dedicated production cluster, TLS, IP allowlist, Cloud Backup/PITR, and real restore drill unexecuted.
- **`AUD-EXT-04` — SMTP:** Live transactional email delivery, SPF/DKIM, and email client HTML rendering unverified.
- **`AUD-EXT-05` — TLS/Proxy:** Live HTTPS/HSTS termination and `X-Forwarded-For` (`trust proxy: 1`) unverified.
- **`AUD-RISK-02` — Rate Limiter Scaling:** In-memory `express-rate-limit` store has not been tested under multi-instance deployment.

## 5. Phase 5.4 Runbook Gap
- `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md` (Review 17) is **not yet approved** and was validated only via static PowerShell AST, Node `vm.Script`, and mocked tests on **Windows PowerShell 5.1** (target runtime is **PowerShell 7.4+ / `pwsh`**). No real `mongodump`, `mongorestore`, `dropDatabase()`, or AWS S3 API calls have been executed.
