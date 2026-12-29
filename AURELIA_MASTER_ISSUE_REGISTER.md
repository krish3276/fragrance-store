# Aurelia — Reconciled Master Issue Register (`AURELIA_MASTER_ISSUE_REGISTER.md`)

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa` (`HEAD`: `ba28e4f`, synced `0/0` with `origin/testing/full-project-qa`)  
**Reconciliation Date:** 2026-12-28 (Post-Review Corrected Edition)  
**Mode:** Strictly Documentation-Only / READ-ONLY

> [!NOTE]
> Every `AUD-BE`, `AUD-FE`, and `AUD-DB` entry was verified directly against current source code on `ba28e4f`. No application code, tests, schemas, indexes, DB records, or Git history were modified. The approved shipping rule remains **free shipping only when post-discount merchandise subtotal is strictly greater than `₹999` (`netMerchandise > threshold`)**.

---

## 1. Git Verification Snapshot

- **Branch:** `testing/full-project-qa` (`HEAD`: `ba28e4f`, `0` ahead / `0` behind `origin/testing/full-project-qa`).
- **Commits since Phase 5.3C (`4332019`):** `299b260`, `a2cb798`, `dddb8f0`, `ba28e4f`.
- **Authorship note:** Git records a single author (`KRISH SIRSATH`), so authorship cannot be attributed separately between Claude, the user, or Antigravity.

---

## 2. Application Correctness & Security Issues (CONFIRMED)

| ID | Category | Severity | Status | Exact Location | Source Evidence & Test Coverage | Recommended Action |
|---|---|---|---|---|---|---|
| AUD-BE-01 | SECURITY | HIGH | **CONFIRMED** | `Backend/Middleware/sanitizeMiddleware.js:30-34` | Express `5.3.0` (`node_modules/express/lib/request.js:230-240`) defines `req.query` as a getter returning a fresh object on every access; `sanitizeInPlace(req.query)` mutates a discarded object. `integration.test.js:925-940` only tests `sanitizeInPlace` directly. | Sanitize via custom query parser or expose sanitized `req.sanitizedQuery`; add Express 5 integration assertion. |
| AUD-BE-06 | SECURITY | MEDIUM | **CONFIRMED** | `Backend/Controllers/authController.js:263-294` | `forgotPassword` awaits `sendEmail(...)` only inside `if (user)` (response-time difference revealing account existence) and propagates SMTP errors as HTTP `500`. No test covers timing or SMTP failure. | Return a **uniform HTTP `200` response** for existing and nonexistent accounts; dispatch email asynchronously with explicit `.catch()` rejection handling/logging (never unhandled rejections); mitigate **email-enumeration timing** (decoupled send + consistent control flow alongside `authLimiter`). |
| AUD-BE-07 | BUG | MEDIUM | **CONFIRMED** | `Backend/Controllers/storefrontController.js:512-519` | `subscribeNewsletter` awaits `sendEmail(...)` after DB upsert; SMTP failure returns `500` even though the user is already subscribed. No test covers SMTP failure. | Dispatch confirmation email asynchronously with rejection logging after upsert. |
| AUD-BE-08 | BUG | MEDIUM | **CONFIRMED** | `couponController.js:206-208`, `reviewController.js:304-306`, `storefrontController.js:564-566` | Invalid boolean query params are coerced to `false` via `=== "true"` instead of `parseBooleanParam` (`utils/pagination.js:84-91`). No tests. | Use `parseBooleanParam` on all three endpoints and add `400` tests. |
| AUD-BE-09 | DATA | MEDIUM | **CONFIRMED** | `Backend/Controllers/productController.js:440-467` | `updateProduct` assigns `req.body.category` and `req.body.collections` without ObjectId validity or `Category.exists` / `Collection.countDocuments` checks (unlike `createProduct`). No test. | Reuse `createProduct`'s existence checks in `updateProduct`. |
| AUD-BE-10 | RELIABILITY | MEDIUM | **CONFIRMED** | `Backend/workers/backgroundWorkers.js:45,111,257-263`, `Backend/server.js:176-187` | Loops do not check `isStopped` per iteration; `stopBackgroundWorkers()` is sync and does not await in-flight work before `mongoose.connection.close(false)`. | Check `isStopped` inside batch loops and await active worker promises during graceful shutdown. |
| AUD-BE-11 | DATA | MEDIUM | **CONFIRMED** | `Backend/utils/transaction.js:3-6` | `isRetryableTransactionError` treats `error.code === 11000` (DuplicateKeyError) as retryable (up to 3 retries). No test. | Remove `11000` from generic retryable transaction errors; handle specific unique collisions explicitly. |
| AUD-BE-12 | DATA | MEDIUM | **CONFIRMED** | `Backend/Controllers/productController.js:543-574` | `updateVariantStock` reads `status: "pending"` alerts without atomically claiming them before `sendEmail`; concurrent restock updates can send duplicate emails. No test. | Define a **notification claim lifecycle** (`pending` → `notifying` via atomic `findOneAndUpdate` with `claimedAt`/`attemptId` → `notified` or `failed`), stale-`notifying` recovery, bounded retry behavior, and duplicate-notification protection. |
| AUD-BE-13 | PERFORMANCE | LOW | **CONFIRMED** | `Backend/Controllers/productController.js:557-573` | `updateVariantStock` awaits `Promise.allSettled(...)` SMTP fan-out inline in the admin `PATCH` response. No test. | Decouple restock email delivery outside the HTTP request using the `AUD-BE-12` claim lifecycle and worker/retry sweep (with failure logging). |
| AUD-BE-14 | DATA | LOW | **CONFIRMED** | `Backend/Controllers/orderController.js:433-436` | Catches any `11000` when `paymentMethod === "Razorpay"` assuming it is the partial unique index on `{ user: 1 }` without checking `keyPattern` / index name. No test. | Inspect `error.keyPattern` / index name before treating `11000` as pending-order collision. |
| AUD-BE-15 | DATA | LOW | **CONFIRMED** | `Backend/Models/index.js:1-37` | Exports 17 of 18 models; `StockAlert` (`Models/stockAlert.js`) is omitted. | Export `StockAlert` from `Models/index.js`. |
| AUD-BE-16 | DATA | LOW | **CONFIRMED** | `Models/product.js:25-30`, `cart.js:14-19`, `order.js:41-45`, `review.js:15-20` | Missing `Number.isInteger` validators on `stock`, `quantity` (cart & order), and `rating`. No schema tests. | Add `Number.isInteger` validators (matching monetary fields). |
| AUD-BE-17 | DATA | LOW | **CONFIRMED** | `Backend/Models/order.js:110-117,294-307` | `Order.paymentDetails.razorpayPaymentId` has no unique constraint (nor lookup index for `paymentService.js:422-425`). No test. | **Before creating an index:** run read-only inspection on target DB(s) for existing duplicate, `null`, or empty-string `razorpayPaymentId` values. Then design a safe **partial unique index** (`partialFilterExpression: { "paymentDetails.razorpayPaymentId": { $type: "string", $gt: "" } }`) so unset/empty values never collide. |
| AUD-BE-18 | BUG | LOW | **CONFIRMED** | `Backend/Controllers/storefrontController.js:228-237` | `adminUpdateContent` assigns `update.featuredSections = sections` without allowlisting/stripping extra keys. No test. | Allowlist expected keys on `featuredSections`. |
| AUD-RISK-01 | RELIABILITY | MEDIUM | **CONFIRMED** | `Backend/utils/email.js:10-48` | `validateEmailWithMx` races `dns.resolveMx` against a 6s timeout and returns HTTP `400 INVALID_EMAIL_DOMAIN` even for transient DNS failures/timeouts. No test. | Distinguish permanent domain failures (`ENOTFOUND`/`ENODATA`) from transient DNS failures/timeouts (`ETIMEOUT`/`SERVFAIL`). |
| AUD-FE-03 | BUG | MEDIUM | **CONFIRMED** | `CartDrawer.jsx:31-47`, `CartPage.jsx:42-77`, `WishlistPage.jsx:19-43`, `HomePage.jsx:255-278`, `ShopPage.jsx:218-238`, `ProductDetailPage.jsx:169-171` | Silent catches and missing `catch` blocks across cart/wishlist/add-to-bag actions. No failure-UI tests. | Add `catch` handlers with clear non-blocking error feedback. |
| AUD-FE-04 | BUG | MEDIUM | **CONFIRMED** | `CartDrawer.jsx:10,17-18`, `CartPage.jsx:36,38,150-156`, `HomePage.jsx:557`, `ProductDetailPage.jsx:596` | `CartDrawer`, `HomePage`, `ProductDetailPage` hardcode `₹999` / `"Free Shipping ₹999+"`; `CartPage.jsx:150-156` shows `"Unlocked: Complimentary Pan-India Shipping"` at exact `₹999` while still charging `₹49`. | Read threshold from `/settings` everywhere and enforce the approved rule (**free shipping strictly when post-discount `netMerchandise > threshold`**, i.e., `> ₹999`). |
| AUD-FE-06 | BUG | MEDIUM | **CONFIRMED** | `frontend/src/pages/HomePage.jsx:35-51,59-119,298-302` | `DUMMY_IMAGES.cat3` has corrupted `width=1024mily`; hotlinks external third-party image hosts; `DUMMY_BESTSELLERS` pads live products with fake ratings/prices. No test. | Fix/replace URLs with owned Cloudinary/local assets and remove fake fallback data. |
| AUD-FE-07 | BUG | MEDIUM | **CONFIRMED** | `frontend/src/pages/ProductDetailPage.jsx:64-74,106-108,588-590` | Network/5xx treated as 404; `reviewComment`/`reviewRating` leak across slug navigation; error `bagFeedback` styled green (`text-secondary`). Happy-path test only. | Separate 404 vs error retry state, reset review draft on slug change, style error text red. |
| AUD-FE-08 | RELIABILITY | MEDIUM | **CONFIRMED** | `frontend/src/App.jsx:108-112,386-393` | `<ErrorBoundary>` sits inside `Auth`/`Cart`/`Wishlist` providers with no route-change reset; catch-all `*` renders `<HomePage />` instead of a 404 page. | Wrap providers or add outer boundary + `key={pathname}`, and add a dedicated `NotFoundPage`. |
| AUD-FE-09 | BUG | MEDIUM | **CONFIRMED** | `ProductForm.jsx:297-298`, `TaxonomyForm.jsx:88-89`, `CouponForm.jsx:145-146` | All 3 admin forms call `setIsDirty(false)` **before** `await onSubmit(...)`, clearing the unsaved-changes guard even if saving fails. No test. | Move `setIsDirty(false)` after `await onSubmit(...)` succeeds. |
| AUD-FE-11 | BUG | LOW | **CONFIRMED** | `frontend/src/pages/HomePage.jsx:22,122,125,1084,1098-1102` | `"Read Our Craft Story →"` links to `/shop` instead of `/atelier`; both `"Oud"` and `"Sandalwood"` link to `query: "Woody"`; `<Tv />` icon used for `"Handcrafted in India"`. | Fix link to `/atelier`, distinguish scent query, swap icon. |
| AUD-FE-12 | BUG | LOW | **CONFIRMED** | `NotifyMeModal.jsx:104-113`, `CancelOrderModal.jsx:85-116`, `ShopPage.jsx:445-451,579-591`, `HomePage.jsx:828-835` | Missing `htmlFor`/`id` in modals, missing Escape on `NotifyMeModal`, missing `aria-current="page"` on pagination, missing `onError` on hover images. | Wire labels/Escape/`aria-current` and add hover `onError`. |
| AUD-FE-13a | PERFORMANCE | LOW | **CONFIRMED** | `frontend/src/components/CartSuggestions.jsx:16-30` | Refetches `GET /products?limit=12` every time `CartDrawer` opens (local state unmounted when drawer closes). | Cache catalog in context/module state with TTL or refresh trigger. |
| AUD-FE-13b | HYGIENE | LOW | **CONFIRMED** | `frontend/src/assets/` | 7 unimported files (`hero.png`, `image.jpg`, `images.jpg`, `images (2).jpg`, `images (3).jpg`, `react.svg`, `vite.svg`). Classified as **code hygiene**, not a confirmed performance defect (Vite excludes unimported ES assets unless bundle evidence proves otherwise). | Verify via bundle report before deleting as repo/code hygiene. |
| AUD-FE-14 | BUG | LOW | **CONFIRMED** | `CartContext.jsx:29-37`, `WishlistContext.jsx:25-33` | Both call `logout()` independently on unmapped 401s without deduplication (concurrent `POST /auth/logout`). | Deduplicate logout in `AuthContext` or handle centrally in `api.js`. |
| AUD-TEST-01 | ERROR | LOW | **CONFIRMED** | `frontend/e2e/storefront-and-admin.spec.js:378` | Mocks `announcementBar: { text: "Free Shipping", isActive: true }` instead of `enabled: true` (`storefrontController.js:26`, `AnnouncementBarEditor.jsx:21`). | Change `isActive` → `enabled` in the E2E mock. |
| AUD-DB-02 | RELIABILITY | MEDIUM | **CONFIRMED** | `Backend/config/db.js:1-13` | Calls bare `mongoose.connect(MONGO_URI)` without driver lifecycle listeners (`error`, `disconnected`, `reconnected`) or explicit connection timeout configuration. | Distinguish **initial connection failure** (startup readiness: fail fast or bounded startup handling) from **reconnection after an established connection** (Mongoose driver auto-reconnect + observability listeners). Do **not** pick arbitrary `maxPoolSize` or retry counts — base any tuning on observed workload and hosting constraints. |
| AUD-DB-04 | PERFORMANCE | MEDIUM | **CONFIRMED** | `backgroundWorkers.js:42,54`, `paymentController.js:84`, `paymentService.js:208,280,387,402` | `$expr` on `paymentExpiresAt` prevents MongoDB from using index range bounds on the expiry index. | Capture `explain("executionStats")` first; evaluate JS `new Date()` range bounds with clock-skew trade-off analysis. |
| AUD-DOC-01 | DOCUMENTATION | MEDIUM | **CONFIRMED** | `PHASE_5_4_DATABASE_INDEX_AUDIT.md` | 5 inaccuracies confirmed: `anomalyKey`→`anomalyId`, `key`→`name`, `unsubscribeToken`→`unsubscribeTokenHash`, `adminGetAllOrders`→`adminListOrders`, `{ isApproved: 1, createdAt: -1 }` vs actual sort `{ rating: -1, createdAt: -1 }`. | Correct doc before implementing indexes. |

---

## 3. `AUD-DB-01` Reconciliation — Previously Proposed vs. Newly Discovered Index Candidates

> [!IMPORTANT]
> **Query-plan evidence is required before creating any index.** Do not create unverified indexes solely from source reading. Capture `explain("executionStats")` on representative data volumes first.
>
> **Compound index field order & range limitations:** Follow the **ESR rule (Equality → Sort → Range)**. Avoid placing two range fields expecting simultaneous tight bounds: in a B-tree compound index, only the **first** range predicate narrows the scan tightly; subsequent range fields (e.g., `startDate` + `expiryDate`, or `createdAt` + `refundInitiatedAt`) must be scanned within the first range's slice.

### A. Previously Proposed Indexes from Approved Phase 5.4 Audit (`COLLSCAN` observed on `perfume_store_test`)
1. **`Product`:** `{ collections: 1, isActive: 1 }` *(Path 1 — `COLLSCAN` observed)*
2. **`Order` (status-filtered):** `{ orderStatus: 1, createdAt: -1 }` *(Path 2 — `SORT -> COLLSCAN` observed)*
3. **`Order` (unfiltered recent sort):** `{ createdAt: -1 }` *(Path 2 — unfiltered admin list & dashboard recent orders)*
4. **`User`:** `{ resetPasswordToken: 1 }` (`sparse: true`) *(Path 3 — `COLLSCAN` observed)*
5. **`Review`:** Previously proposed `{ isApproved: 1, createdAt: -1 }` *(Path 4 — `SORT -> COLLSCAN` observed)*. **Reconciliation note:** Actual homepage feed (`reviewController.js:43-48`) sorts `{ rating: -1, createdAt: -1 }`, so verify `{ isApproved: 1, rating: -1, createdAt: -1 }` with `explain("executionStats")` before creating.

### B. Newly Discovered Index Candidates (`NEEDS EXPLAIN PLAN` — NOT Confirmed Bugs)
These paths lack a matching index in current schemas, but **have not yet been verified with `explain("executionStats")`** and are therefore classified as **optimization candidates**, not confirmed bugs:
- **`Order` refund reconciliation** (`refundService.js:462-477`): filters `orderStatus`, `paymentStatus`, `paymentDetails.refundStatus`, `paymentDetails.refundInitiatedAt` (range).
- **`Order` dashboard/analytics** (`dashboardController.js:35-42,191-285`): filters `paymentStatus`, `orderStatus`, `createdAt` (range), `paymentDetails.refundStatus`.
- **`User` admin list** (`userController.js:249`): sorts `{ createdAt: -1 }`.
- **`Review` admin list** (`reviewController.js:312-317`): filters `isApproved`, sorts `{ createdAt: -1 }`.
- **`Coupon`** (`couponController.js:133-136,207`): filters `isActive`, `startDate` (range), `expiryDate` (range) — *multiple range conditions limitation applies*; admin list sorts `{ createdAt: -1 }`.
- **`NewsletterSubscriber`** (`storefrontController.js:558-563`): filters `isSubscribed`, sorts `{ createdAt: -1 }`.
- **`ContactMessage`** (`storefrontController.js:413`): filters `status`, sorts `{ createdAt: -1 }` (currently zero custom indexes).

*(Note: `Order.paymentDetails.razorpayPaymentId` is tracked separately as data-integrity item `AUD-BE-17`.)*

---

## 4. Repository Hygiene (Not Application Defects)

| ID | Category | Severity | Status | Location | Notes |
|---|---|---|---|---|---|
| AUD-DB-03 | HYGIENE | MEDIUM | **PARTIALLY RESOLVED** | `.gitignore:27-33` | `.gitignore` now excludes `*.archive`, `*.archive.gz`, `*.bson`, `*.dump`, `*.gz`, and `Backend/scripts/backups/`. `Backend/scripts/backups/taxonomy-backup-2026-12-14T06-07-24-314Z.json` remains tracked in Git. **Required before untracking:** inspect file contents for any sensitive/customer/credential data before deciding whether to untrack (`git rm --cached`) or remediate exposure. |

---

## 5. Minor Copy Nuances on Already-Fixed Items

- **`AdminDashboardPage.jsx:577`** (`AUD-FE-01`): Subtitle reads `{derived.ordersToShip} active (Pending / Confirmed / Processing)` (omits COD/Paid caveat for Pending).
- **`AdminAnalyticsPage.jsx:319`** (`AUD-BE-04`): Revenue Trend subtitle reads `Daily non-cancelled order revenue over the last ${days} days` (inconsistent with `Placed Sales` / `active orders (COD + Paid)`).

---

## 6. Deferred Deployment & External Operations (Outside Application Correctness)

- **`AUD-DEP-01` (DEPLOYMENT):** Hosting provider selection, deployment config (`vercel.json`/`render.yaml`/`Dockerfile`/`Procfile`), and SPA fallback rewrite (`/* -> /index.html`).
- **`AUD-DEP-02` (DEPLOYMENT):** Automated full-DB backup provisioning & verified restore drill; Phase 5.4 Review 17 runbook awaits independent review and `pwsh` 7.4+ execution.
- **`AUD-EXT-01`–`05` (EXTERNAL VERIFICATION):** Live Cloudinary 5 MB preset, `RAZORPAY_WEBHOOK_SECRET` + live payments/webhooks/refunds, production Atlas cluster + Cloud Backup/PITR, live SMTP delivery/SPF/DKIM, HTTPS/TLS/HSTS termination.
- **Deferred Future Features (Not Defects):** `AUD-DEF-01` (Dynamic pricing), `AUD-DEF-02` (Scent Exchange).
