# Aurelia — Post-Claude Change Report (`AURELIA_POST_CLAUDE_CHANGE_REPORT.md`)

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Baseline:** `4332019` (Phase 5.3C commit) → **Current `HEAD`:** `ba28e4f`  
**Date:** 2026-12-28

> [!NOTE]
> Git commit metadata lists a single author (`KRISH SIRSATH`). This report cannot independently distinguish which edits were authored by Claude vs. the user vs. Antigravity; it documents **all commits made since the Phase 5.3C baseline (`4332019`)** and their exact verification status.

---

## 1. Commits Inspected Since `4332019`

1. **`299b260`** (`2026-12-28 12:37:59 +0530`) — `fix: correct dashboard AOV, awaiting-dispatch filter, and order email fields` (6 files, `+347/-10`)
2. **`a2cb798`** (`2026-12-28 12:38:00 +0530`) — `docs: add master project audit and Phase 5.4 backup runbook revisions (Reviews 10-17)` (14 markdown docs, `+2511`)
3. **`dddb8f0`** (`2026-12-28 12:48:32 +0530`) — `fix(analytics): exclude unpaid Razorpay orders from placed-sales metrics (AUD-BE-04)` (4 files, `+77/-8`)
4. **`ba28e4f`** (`2026-12-28 14:29:39 +0530`) — `fix: handle payment failure, validate prod env, ignore backups` (8 files, `+423/-28`)

---

## 2. POST-CLAUDE CHANGE REGISTER

| ID | File | Change | Intended Fix | Verification | Status |
|---|---|---|---|---|---|
| CHG-01 | `frontend/src/pages/admin/AdminDashboardPage.jsx` | Reads `periodSummary.avgOrderValue` instead of `averageOrderValue`; adds `isOrderAwaitingDispatch(order)` using `stats?.ordersAwaitingDispatch` and updates `"Dispatch"` link; updates `"non-cancelled"` label to `"active orders (COD + Paid)"` | `AUD-FE-01`, item 5 awaiting-dispatch rule, `AUD-BE-04` label | `AdminDashboardPage.test.jsx` (PASS), `eslint` (PASS); Playwright admin E2E not re-run | VERIFIED (unit); E2E pending |
| CHG-02 | `Backend/Controllers/dashboardController.js` | Adds `ordersAwaitingDispatch` to `getDashboardStats` (`Confirmed`/`Processing` OR `Pending` + (`COD`/`Paid`)); applies Option A (`orderStatus != Cancelled` AND (`COD` OR `Paid`)) to all 7 `Order.aggregate` pipelines in `getDashboardAnalytics` | Item 5 awaiting-dispatch rule, `AUD-BE-04` | `dashboardStats.test.js` (2/2 PASS, mocked); live DB query not run | VERIFIED (mocked) |
| CHG-03 | `Backend/services/emailService.js` | Uses `order.discount` instead of `order.discountAmount`; uses `order.paymentDetails?.refundStatus`; handles `Cancelled` + `Refunded`/`Processed`, `Paid`, and `Failed` (honest contact-support CTA) | `AUD-BE-02`, `AUD-BE-03`, refund wording | `emailService.test.js` (4/4 PASS, mocked); real SMTP rendering not tested | VERIFIED (mocked) |
| CHG-04 | `frontend/src/pages/admin/AdminAnalyticsPage.jsx` | Updates empty state to `"No active orders (COD + Paid)"` and KPI label to `"Placed Sales (${days}d)"` | `AUD-BE-04` label accuracy | `eslint` (PASS); no dedicated component test or Playwright re-run | PARTIALLY VERIFIED |
| CHG-05 | `frontend/src/components/PriceDisplay.jsx` | Removes `deriveCompareAtPrice`; renders strikethrough MRP & `"% off"` badge only when `compareAtPrice != null && compareAtPrice > price` | `AUD-FE-05` | `PriceDisplay.test.jsx` (3/3 PASS), `eslint` (PASS); Playwright E2E not re-run | VERIFIED (unit) |
| CHG-06 | `frontend/src/pages/CheckoutPage.jsx` | Adds `autoAppliedCouponRef` so `?coupon=CODE` auto-applies once (incl. late cart load) and stays removed; adds Razorpay `rzp.on?.("payment.failed", ...)` handler without cancelling order or clearing cart; clears stale `errorMessage` on `handler` | `AUD-FE-02`, `AUD-FE-10` | `CheckoutPage.test.jsx` (6/6 PASS, minor `act(...)` warnings), `eslint` (PASS); live Razorpay modal retry not tested | VERIFIED (unit); live SDK pending |
| CHG-07 | `Backend/config/env.js` | Adds `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` to `validateProductionEnv()` (names only in error messages) | `AUD-BE-05` | `envValidation.test.js` (3/3 PASS) + `integration.test.js` (PASS) | VERIFIED |
| CHG-08 | `.gitignore` | Adds `*.archive`, `*.archive.gz`, `*.bson`, `*.dump`, `*.gz`, `Backend/scripts/backups/` | `AUD-DB-03` | Verified with `git ls-files`; note existing `taxonomy-backup-2026-12-14T06-07-24-314Z.json` remains tracked | PARTIALLY VERIFIED (tracked file remains) |
| CHG-09 | `Backend/tests/dashboardStats.test.js`, `emailService.test.js`, `envValidation.test.js`, `integration.test.js` | New mocked unit tests + updated `integration.test.js` env snapshot | Test coverage for CHG-02, CHG-03, CHG-07 | 9/9 mocked unit tests PASS; 28/28 integration tests PASS | VERIFIED |
| CHG-10 | `frontend/src/test/AdminDashboardPage.test.jsx`, `PriceDisplay.test.jsx`, `CheckoutPage.test.jsx` | New/expanded Vitest unit tests | Test coverage for CHG-01, CHG-05, CHG-06 | 29/29 Vitest tests PASS | VERIFIED |
| CHG-11 | `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md` & `PHASE_5_4_REVIEW_10`–`17` reports, `AURELIA_MASTER_*` reports | Runbook revisions (Reviews 10–17) + master audit docs | Phase 5.4 documentation & audit baseline | Static AST/VM/mocked checks only; **not** approved or tested on real Atlas/S3/`pwsh` 7.4+ | PARTIALLY VERIFIED |

---

## 3. Regression Risk Notes

- **Playwright E2E staleness:** `CheckoutPage.jsx`, `PriceDisplay.jsx`, `AdminDashboardPage.jsx`, and `AdminAnalyticsPage.jsx` were modified after Phase 5.3C (`4332019`). Re-run Playwright (`customer-journeys.spec.js` and `admin-and-security.spec.js`) before final release.
- **No production runtime regression observed** in backend integration (`28/28`) or frontend Vitest (`29/29`).
- **Minor test hygiene note:** The new Razorpay test in `CheckoutPage.test.jsx` logs React `act(...)` warnings when invoking `rzpOptions.handler` and `payment.failed` directly, though all assertions pass.
- **No unverified breaking change:** `getDashboardStats` revenue logic was intentionally preserved unchanged.
