# Aurelia — Already Fixed & False Positives (`AURELIA_FALSE_POSITIVES_AND_ALREADY_FIXED.md`)

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa` (`HEAD`: `ba28e4f`)  
**Date:** 2026-12-28 (Post-Review Corrected Edition)

---

## 1. Source-Verified FIXED Issues (8)

| ID | Issue | Commit | Current Source Verification | Test Coverage |
|---|---|---|---|---|
| AUD-BE-02 | Confirmation email read `order.discountAmount` instead of `order.discount` | `299b260` | `Backend/services/emailService.js:122` uses `order.discount` (matches `Models/order.js:214`) | `Backend/tests/emailService.test.js:29-54` |
| AUD-BE-03 | Cancellation email read `order.refundStatus` instead of `paymentDetails.refundStatus` and ignored `Refunded`/`Failed` | `299b260` | `Backend/services/emailService.js:158-166` reads `order.paymentDetails?.refundStatus` and handles `Refunded`/`Processed`, `Paid`, and `Failed` (asks customer to contact support) | `Backend/tests/emailService.test.js:56-108` |
| AUD-BE-04 | `getDashboardAnalytics` included unpaid `Pending` Razorpay orders | `dddb8f0` | `Backend/Controllers/dashboardController.js:173-180,284` applies Option A (`orderStatus != "Cancelled"` AND (`COD` OR `Paid`)) to all 7 `Order.aggregate` pipelines | `Backend/tests/dashboardStats.test.js:116-159` *(minor subtitle wording at `AdminAnalyticsPage.jsx:319` noted in Master Register)* |
| AUD-BE-05 | `validateProductionEnv()` omitted Razorpay & SMTP vars | `ba28e4f` | `Backend/config/env.js:49-54` requires `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` (names only in errors) | `Backend/tests/envValidation.test.js`, `integration.test.js` |
| AUD-FE-01 | `AdminDashboardPage` read `averageOrderValue` instead of `avgOrderValue` & counted unpaid Razorpay in awaiting dispatch | `299b260` | `AdminDashboardPage.jsx:195-199,249-253,765` reads `avgOrderValue` and uses `ordersAwaitingDispatch` / `isOrderAwaitingDispatch` | `frontend/src/test/AdminDashboardPage.test.jsx` *(minor subtitle wording at `line 577` noted in Master Register)* |
| AUD-FE-02 | `?coupon=CODE` re-applied after user clicked Remove | `ba28e4f` | `CheckoutPage.jsx:52,147-155,895-898` uses `autoAppliedCouponRef` so it auto-applies once (even on late cart load) and stays removed | `frontend/src/test/CheckoutPage.test.jsx:299` |
| AUD-FE-05 | `PriceDisplay.jsx` fabricated fake MRP & discount badge | `ba28e4f` | `PriceDisplay.jsx:10` renders MRP & `% off` only when `compareAtPrice != null && compareAtPrice > price` | `frontend/src/test/PriceDisplay.test.jsx` (3 tests) |
| AUD-FE-10 | `CheckoutPage.jsx` lacked Razorpay `payment.failed` handler | `ba28e4f` | `CheckoutPage.jsx:339-348` handles `payment.failed` without cancelling order or clearing cart; clears stale alert on `handler` | `frontend/src/test/CheckoutPage.test.jsx:383` |

## 2. Reclassified / Partially Resolved Items

- **`AUD-DB-03` (Repository Hygiene — Partially Resolved):** `.gitignore:27-33` already contains `*.archive`, `*.archive.gz`, `*.bson`, `*.dump`, `*.gz`, and `Backend/scripts/backups/`. The remaining task is **repository hygiene**: inspect `Backend/scripts/backups/taxonomy-backup-2026-12-14T06-07-24-314Z.json` for sensitivity before deciding whether to untrack it.
- **`AUD-FE-13b` (Unused `src/assets/` — Code Hygiene, Not Performance Bug):** Unimported ES assets are typically omitted from Vite production bundles; classified as **code hygiene** unless bundle evidence proves otherwise.
- **`AUD-DB-01` (Newly Discovered Index Candidates — Not Confirmed Bugs):** Queries outside the 5 previously proposed Phase 5.4 indexes are reclassified as **optimization candidates pending `explain("executionStats")`**.

## 3. False Positives / Not Defects

- **`AUD-DEF-01` (Dynamic pricing engine)** & **`AUD-DEF-02` (Scent Exchange):** Intentionally deferred roadmap features, **not** bugs.
- **Approved Shipping Rule (`> ₹999` post-discount):** Free shipping applies **only** when post-discount merchandise subtotal is **strictly greater than `₹999`** (`netMerchandise > threshold`). The calculation in `CartPage.jsx:36` and `CheckoutPage.jsx:159` is correct; only the UI copy/unlock indicator (`AUD-FE-04`) is wrong.
- **Contact form rate limit:** Already protected by `publicFormLimiter` (`5 req / 15m`) at `Backend/routes/storefrontRoutes.js:15`.
- **Missing test coverage:** Tracked in `AURELIA_AUDIT_GAPS.md` — **not** counted as application bugs.
