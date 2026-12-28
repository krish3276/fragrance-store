# Aurelia — Project Health Summary (`AURELIA_PROJECT_HEALTH_SUMMARY.md`)

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Date:** 2026-12-28

---

## 1. Issue Counts at a Glance

| Metric | Count |
|---|---:|
| **Confirmed actual defects / findings** | **41** |
| **Suspected / previously reported risks (unreverified)** | **4** |
| **External verification pending (NOT TESTED)** | **5** |
| **Intentionally deferred future features (not defects)** | **2** |
| **Total entries in Master Issue Register** | **52** |

### By Severity
- **CRITICAL:** 0
- **HIGH:** 13 *(10 confirmed defects + 3 external pending)*
- **MEDIUM:** 22 *(19 confirmed + 1 suspected + 2 external pending)*
- **LOW:** 14 *(11 confirmed + 3 suspected/previously reported)*
- **INFO:** 3 *(1 doc note + 2 deferred features)*

### By Category
- **BUG:** 17
- **DATA:** 8
- **DEPLOYMENT:** 6
- **PERFORMANCE:** 5
- **RELIABILITY:** 5
- **SECURITY:** 5
- **INCOMPLETE:** 3 *(1 Razorpay `payment.failed` listener + 2 intentionally deferred future features)*
- **DOCUMENTATION:** 2
- **ERROR:** 1 *(E2E mock mismatch)*

---

## 2. Quick Owner Snapshot

### Broken / Incorrect Customer Features
- **URL-prefilled coupons cannot be removed** on Checkout (`AUD-FE-02`).
- **Order confirmation emails omit coupon discounts** (`AUD-BE-02`) and **cancellation emails always say refund `Pending`** (`AUD-BE-03`).
- **Fake strikethrough MRPs** are synthesized when `compareAtPrice` is absent (`AUD-FE-05`).
- **Broken/hotlinked homepage images & fake `DUMMY_BESTSELLERS` fallback** (`AUD-FE-06`), plus **mismatched "Free Shipping ₹999+" copy** vs `> ₹999` rule (`AUD-FE-04`).
- **Missing Razorpay `payment.failed` handler** (`AUD-FE-10`), **silent cart/wishlist failures** (`AUD-FE-03`), **ProductDetailPage review/error bugs** (`AUD-FE-07`).

### Broken / Incorrect Admin Features
- **Dashboard AOV always displays `₹0`** (`AUD-FE-01`).
- **Analytics inflates revenue** with unpaid `Pending` Razorpay orders (`AUD-BE-04`).
- **Invalid boolean filters coerce silently to `false`** (`AUD-BE-08`); **`updateProduct` skips category/collection existence checks** (`AUD-BE-09`).
- **Admin forms clear unsaved-changes guard before save succeeds** (`AUD-FE-09`).

### Top Security, Database & Deployment Risks
- **Express 5 `req.query` sanitization is a no-op** (`AUD-BE-01`).
- **`.gitignore` omits DB backup/dump patterns** (`AUD-DB-03`).
- **Missing MongoDB indexes** across 7 models (`AUD-DB-01`).
- **`validateProductionEnv()` omits Razorpay & SMTP** (`AUD-BE-05`).
- **No hosting config or SPA fallback rewrite** (`AUD-DEP-01`).
- **No verified full-DB backup / restore** (`AUD-DEP-02`).

---

## 3. What Is Working (Based on Code Inspection & Passing Tests)
- Frontend ESLint: **0 errors, 0 warnings** (re-run live in this audit).
- Frontend Vitest: **11/11 files, 23/23 tests passed** (re-run live in this audit).
- Strong auth (`bcryptjs`, timing-safe login, `tokenVersion`, single-use reset tokens), RBAC (`/api/admin/*`), and IDOR scoping.
- Atomic transactional checkout, stock deduction, coupon limits, and selective cart clearing.
- HMAC-verified Razorpay webhooks with durable lease-fenced queue and idempotent refunds.
- Graceful `SIGTERM`/`SIGINT` shutdown and `/health` endpoint.
- Isolated Playwright E2E harness targeting `TEST_MONGO_URI`.

---

## 4. External Checks Still Pending
1. Live Cloudinary 5 MB & format preset enforcement (`AUD-EXT-01`).
2. `RAZORPAY_WEBHOOK_SECRET` + live webhook/payment/refund tests (`AUD-EXT-02`).
3. Production MongoDB Atlas cluster, backups/PITR, and real restore drill (`AUD-EXT-03`).
4. Live SMTP delivery, SPF/DKIM, and rendered emails (`AUD-EXT-04`).
5. Live HTTPS/TLS/HSTS and proxy header setup (`AUD-EXT-05`).

---

## 5. Production Launch Decision

> **Decision: DO NOT proceed with a real customer-facing production launch today.**

**Specific reasons NOT to proceed:**
1. Customer-facing email receipts omit discounts and report wrong refund status (`AUD-BE-02`, `AUD-BE-03`).
2. Unremovable URL-prefilled coupon (`AUD-FE-02`), fake synthesized MRPs (`AUD-FE-05`), and missing Razorpay `payment.failed` handling (`AUD-FE-10`).
3. Express 5 `req.query` sanitization is a no-op (`AUD-BE-01`).
4. No hosting config, SPA rewrite rule, verified full-DB backups/restore, or live Cloudinary/Razorpay webhook/SMTP verification (`AUD-DEP-01`, `AUD-DEP-02`, `AUD-EXT-01`–`05`).
5. `validateProductionEnv()` allows booting in production without Razorpay/SMTP credentials (`AUD-BE-05`).
6. Admin dashboard shows `₹0` AOV and inflated analytics revenue (`AUD-FE-01`, `AUD-BE-04`).

---

## 6. Recommended Order for Future Remediation
1. **Launch-Blocking Correctness & Security:** `AUD-BE-01`, `AUD-BE-02`, `AUD-BE-03`, `AUD-FE-02`, `AUD-FE-05`, `AUD-FE-10`, `AUD-BE-05`, `AUD-DB-03`.
2. **Admin & Data Integrity:** `AUD-FE-01`, `AUD-BE-04`, `AUD-DB-01`, `AUD-DB-02`, `AUD-BE-09`, `AUD-BE-11`, `AUD-BE-12`, `AUD-BE-10`.
3. **Storefront UX & Polish:** `AUD-FE-03`, `AUD-FE-04`, `AUD-FE-06`, `AUD-FE-07`, `AUD-FE-08`, `AUD-FE-09`, `AUD-FE-11`, `AUD-FE-12`.
4. **Deployment, Backups & Live Verification:** `AUD-DEP-01`, `AUD-DEP-02`, `AUD-DOC-01`, and `AUD-EXT-01` through `AUD-EXT-05`.
