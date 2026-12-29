# Aurelia — Code Quality Roadmap (`AURELIA_CODE_QUALITY_ROADMAP.md`)

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa` (`HEAD`: `ba28e4f`)  
**Date:** 2026-12-28 (Post-Review Corrected Edition)

---

## 1. Security and Functional Correctness

| Task | IDs | Dependencies | Acceptance Criteria |
|---|---|---|---|
| Fix Express 5 `req.query` sanitization | `AUD-BE-01` | None | Operator keys (`$`, `.`) and prototype keys in query strings are stripped before reaching controllers; integration test asserts sanitized query behavior end-to-end. |
| Fix `forgotPassword` uniform response & async email | `AUD-BE-06` | None | Existing and nonexistent accounts return identical HTTP `200`; SMTP runs asynchronously with explicit `.catch()` logging (no unhandled rejections); enumeration timing gap reduced alongside `authLimiter`. |
| Fix `subscribeNewsletter` non-blocking email | `AUD-BE-07` | None | DB upsert succeeds with `200`/`201` even if SMTP fails; email rejection is caught and logged. |
| Enforce boolean query validation | `AUD-BE-08` | None | `couponController`, `reviewController`, and `storefrontController` use `parseBooleanParam`; invalid values return `400`. |
| Allowlist `featuredSections` keys | `AUD-BE-18` | None | Unexpected keys on `featuredSections` are stripped or rejected in `adminUpdateContent`. |

---

## 2. Backend Reliability and Data Integrity

| Task | IDs | Dependencies | Acceptance Criteria |
|---|---|---|---|
| Validate category/collections in `updateProduct` | `AUD-BE-09` | None | Invalid or nonexistent ObjectIds return `400`/`404`, matching `createProduct`. |
| Fix transaction `11000` retry & Razorpay catch | `AUD-BE-11`, `AUD-BE-14` | None | `isRetryableTransactionError` excludes generic `11000`; `orderController` inspects `keyPattern`/index name before treating `11000` as pending-order collision. |
| Atomic restock notification lifecycle & async dispatch | `AUD-BE-12`, `AUD-BE-13` | Worker shutdown readiness (`AUD-BE-10` preferred) | `StockAlert` uses `pending -> notifying -> notified/failed` atomic claim with `claimedAt` lease, stale recovery, bounded retries, duplicate-email prevention, and dispatch outside HTTP response. |
| Graceful worker loop stop & DB connection lifecycle | `AUD-BE-10`, `AUD-DB-02` | None | Batch loops check `isStopped`; shutdown awaits in-flight worker work; `config/db.js` distinguishes initial startup failure from post-connect reconnection listeners (no arbitrary pool/retry constants without workload data). |
| Schema integrity & barrel export | `AUD-BE-15`, `AUD-BE-16` | None | `StockAlert` exported from `Models/index.js`; `Number.isInteger` enforced on `stock`, `quantity` (cart/order), and `rating`. |
| Safe unique index on `Order.paymentDetails.razorpayPaymentId` | `AUD-BE-17` | Read-only duplicate/null/empty ID inspection on target DBs | Inspection confirms zero duplicate non-empty values; partial unique index (`{ $type: "string", $gt: "" }`) designed and verified against duplicate inserts and multiple unset orders. |
| Refine DNS MX error classification | `AUD-RISK-01` | None | Transient DNS failures/timeouts are distinguished from permanent domain errors (`ENOTFOUND`/`ENODATA`). |

---

## 3. Frontend Correctness and UX

| Task | IDs | Dependencies | Acceptance Criteria |
|---|---|---|---|
| Align free-shipping copy & unlock check | `AUD-FE-04` | None | All UI surfaces read `/settings` threshold and enforce the approved rule: **free shipping only when post-discount `netMerchandise > threshold` (`> ₹999`)**. `CartPage` & `CartDrawer` do **not** show unlocked at exact `₹999`. |
| Fix admin form `isDirty` timing | `AUD-FE-09` | None | `ProductForm`, `TaxonomyForm`, and `CouponForm` call `setIsDirty(false)` only after `await onSubmit(...)` resolves. |
| Add error handling to cart/wishlist/bag mutations | `AUD-FE-03` | None | No silent catches or missing `catch` blocks; failed mutations show user-facing error feedback without wiping state. |
| Clean up `HomePage` media, links & icons | `AUD-FE-06`, `AUD-FE-11` | None | `width=1024mily`, third-party hotlinks, and `DUMMY_BESTSELLERS` removed; Craft Story links to `/atelier`; scent queries distinct; `Tv` icon replaced. |
| Fix `ProductDetailPage` error/draft/styling | `AUD-FE-07` | None | 5xx/network shows retry state (not 404); `reviewComment`/`reviewRating` reset on slug change; error `bagFeedback` uses error styling. |
| Improve `ErrorBoundary`, 404 route & 401 logout dedupe | `AUD-FE-08`, `AUD-FE-14` | None | Outer boundary catches provider errors and resets on navigation; `*` renders `NotFoundPage`; concurrent unmapped 401s fire `logout()` once. |
| Accessibility, cache & minor copy/hygiene | `AUD-FE-12`, `AUD-FE-13a`, `AUD-FE-13b`, minor copy | Bundle check for `AUD-FE-13b` | Modal labels/Escape, `aria-current="page"`, hover `onError`, `CartSuggestions` caching, minor subtitle wording (`AdminDashboardPage.jsx:577`, `AdminAnalyticsPage.jsx:319`), and unused `src/assets/` cleanup after confirming unbundled. |

---

## 4. Database Optimization (Evidence-Gated)

| Task | IDs | Dependencies | Acceptance Criteria |
|---|---|---|---|
| Correct `PHASE_5_4_DATABASE_INDEX_AUDIT.md` | `AUD-DOC-01` | None | All 5 inaccuracies corrected (`anomalyId`, `name`, `unsubscribeTokenHash`, `adminListOrders`, `{ rating: -1, createdAt: -1 }`). |
| Capture `explain("executionStats")` for proposed & candidate indexes | `AUD-DB-01`, `AUD-DB-04` | `AUD-DOC-01` | Query plans captured on representative data; compound indexes follow ESR order; multiple-range trade-offs (`startDate`/`expiryDate`, `createdAt`/`refundInitiatedAt`) documented; only proven-beneficial indexes approved. |
| Repository hygiene: inspect tracked taxonomy backup | `AUD-DB-03` | None | File inspected for sensitive/customer/credential data **before** any decision to untrack (`git rm --cached`). |

---

## 5. Regression Testing and Verification

| Task | IDs | Dependencies | Acceptance Criteria |
|---|---|---|---|
| Fix E2E `announcementBar` mock field | `AUD-TEST-01` | None | Mock uses `enabled: true` matching backend and editor. |
| Re-run Playwright E2E suites (`5.3B` & `5.3C`) | Post-fix regression | Tracks 1–3 complete | Both suites pass against isolated `TEST_MONGO_URI` (`perfume_store_test`). |
| Run frontend production build & full unit/integration suites | Post-fix regression | Tracks 1–3 complete | `npm run lint`, `npm test`, `npm run build`, and `Backend/tests/integration.test.js` all pass with zero regressions. |
| Add missing regression tests listed in `AURELIA_AUDIT_GAPS.md` | Coverage gaps | Corresponding fixes | Targeted tests cover every fixed issue in Tracks 1–3. |

---

## 6. Deferred Deployment and External Operations (Separate from Active App Correctness)

| Task | IDs | Dependencies | Acceptance Criteria |
|---|---|---|---|
| Hosting selection, deployment config & SPA fallback rewrite | `AUD-DEP-01` | Track 5 green | Platform config deployed with `/* -> /index.html` HTTP `200` rewrite; deep-link refresh verified. |
| Phase 5.4 Review 17 approval & real Atlas/S3 backup drill | `AUD-DEP-02`, `AUD-EXT-03` | Independent runbook review, `pwsh` 7.4+ host | Runbook approved; Atlas Cloud Backup/PITR configured; isolated restore drill verified. |
| External provider verification | `AUD-EXT-01`, `02`, `04`, `05` | Production accounts/hosting | Cloudinary 5 MB preset rejection, `RAZORPAY_WEBHOOK_SECRET` + live webhook/refunds, live SMTP/SPF/DKIM, and HTTPS/HSTS/proxy headers verified. |
| Multi-instance rate-limit & performance checks | `AUD-RISK-02`, `03`, `04` | Deployment topology | Redis store evaluated if scaling >1 instance; Lighthouse re-run; `npm audit` reviewed. |
