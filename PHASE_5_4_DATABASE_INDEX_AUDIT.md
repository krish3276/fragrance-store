# Phase 5.4 — Database Index Audit

**Project:** Aurelia — Maison de Parfum  
**Database Inspected (Read-Only):** `perfume_store_test` (`TEST_MONGO_URI`)  
**Date:** 2026-12-24

---

## Correction Summary (Audit Review)

- **Section 1:** Expanded the inventory to list **all 18 inspected Mongoose models** individually, including `ContactMessage` (which has no custom indexes beyond `_id`).
- **Section 2 & 3:** Explicitly distinguished the **4 observed unindexed query paths (`COLLSCAN`)** from the **5 proposed index definitions**, explained why `Order` requires **two separate proposed indexes** (`{ orderStatus: 1, createdAt: -1 }` and `{ createdAt: -1 }`), and cross-checked each proposed index against actual controller filters and `.sort()` calls. All index changes remain deferred.

---

## 1. Complete Inventory of All 18 Mongoose Models

| # | Model (`collection`) | Schema-Defined Indexes (Beyond `_id`) | Unique / Special Options |
|---:|---|---|---|
| 1 | `User` (`users`) | `{ email: 1 }` | `unique: true` |
| 2 | `Product` (`products`) | `{ slug: 1 }`, `{ "variants.sku": 1 }`, `{ category: 1, isActive: 1 }`, `{ name: 1 }`, `{ gender: 1, fragranceFamily: 1, isActive: 1 }`, `{ isFeatured: 1, isActive: 1 }`, `{ name: "text", description: "text" }` | `slug` & `variants.sku` `unique: true` |
| 3 | `Category` (`categories`) | `{ name: 1 }`, `{ slug: 1 }` | Both `unique: true` |
| 4 | `Collection` (`collections`) | `{ name: 1 }`, `{ slug: 1 }` | Both `unique: true` |
| 5 | `Cart` (`carts`) | `{ user: 1 }` | `unique: true` |
| 6 | `Wishlist` (`wishlists`) | `{ user: 1 }` | `unique: true` |
| 7 | `Order` (`orders`) | `{ orderNumber: 1 }`, `{ user: 1, createdAt: -1 }`, `{ user: 1 }` (partial), `{ "paymentDetails.razorpayOrderId": 1 }`, `{ paymentMethod: 1, orderStatus: 1, paymentStatus: 1, paymentExpiresAt: 1 }` | `orderNumber` unique; partial `{ user: 1 }` unique for pending Razorpay; `razorpayOrderId` sparse |
| 8 | `Review` (`reviews`) | `{ user: 1, product: 1 }`, `{ product: 1, createdAt: -1 }`, `{ product: 1, isApproved: 1, createdAt: -1 }` | `{ user: 1, product: 1 }` `unique: true` |
| 9 | `Coupon` (`coupons`) | `{ code: 1 }` | `unique: true` |
| 10 | `CouponUsage` (`coupon_usages`) | `{ coupon: 1, user: 1 }` | `unique: true` |
| 11 | `StockAlert` (`stock_alerts`) | `{ product: 1, variantId: 1, email: 1 }`, `{ product: 1, variantId: 1, status: 1 }` | `{ product: 1, variantId: 1, email: 1 }` `unique: true` |
| 12 | `WebhookEvent` (`webhook_events`) | `{ eventId: 1 }`, `{ status: 1, nextAttemptAt: 1 }`, `{ status: 1, processingStartedAt: 1 }`, `{ expiresAt: 1 }` | `eventId` unique; `expiresAt` TTL (`expireAfterSeconds: 0`) |
| 13 | `PaymentAnomaly` (`payment_anomalies`) | `{ anomalyKey: 1 }`, `{ razorpayPaymentId: 1 }`, `{ refundStatus: 1, refundInitiatedAt: 1 }` | `anomalyKey` & `razorpayPaymentId` `unique: true` |
| 14 | `Counter` (`counters`) | `{ key: 1 }` | `unique: true` |
| 15 | `SiteContent` (`site_contents`) | `{ key: 1 }` | `unique: true` |
| 16 | `StoreSettings` (`store_settings`) | `{ key: 1 }` | `unique: true` |
| 17 | `NewsletterSubscriber` (`newsletter_subscribers`) | `{ email: 1 }`, `{ unsubscribeToken: 1 }` | Both `unique: true` |
| 18 | `ContactMessage` (`contact_messages`) | *None (default `_id` index only)* | None |

---

## 2. Read-Only Explain Plan Verification (`perfume_store_test`)

| Query Tested | Winning Plan Stage | Docs Examined | Assessment |
|---|---|---:|---|
| `Product.findOne({ slug: "e2e-royal-oud", isActive: true })` | `LIMIT -> FETCH -> IXSCAN` | 1 | **PASS** (unique `slug` index) |
| `Order.find({ user }).sort({ createdAt: -1 })` | `PROJECTION_DEFAULT -> FETCH -> IXSCAN` | 0 | **PASS** (`{ user: 1, createdAt: -1 }`) |
| `Product.find({ isActive: true, collections: id })` | `COLLSCAN` | 3 | **GAP (Path 1)** |
| `Order.find({ orderStatus: "Pending" }).sort({ createdAt: -1 }).limit(20)` | `PROJECTION_DEFAULT -> SORT -> COLLSCAN` | 0 | **GAP (Path 2)** |
| `User.findOne({ resetPasswordToken })` | `LIMIT -> PROJECTION_SIMPLE -> COLLSCAN` | 1 | **GAP (Path 3)** |
| `Review.find({ isApproved: true }).sort({ createdAt: -1 }).limit(4)` | `SORT -> COLLSCAN` | 0 | **GAP (Path 4)** |

---

## 3. Four Observed Unindexed Paths → Five Proposed Indexes (All Deferred)

1. **Path 1 (`Product` collection filter):** `productController.js` filters active products by `collections` (`isActive: true, collections: colId`).
   - **Proposed Index 1 (`Product`):** `productSchema.index({ collections: 1, isActive: 1 });`
2. **Path 2 (`Order` admin listing & dashboard recent orders):**
   - `orderController.js:461-470` (`adminGetAllOrders`) queries `Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)` both **with** `filter.orderStatus` and **without** `orderStatus` (default unfiltered admin orders list), and `dashboardController.js:105-109` runs `Order.find().sort({ createdAt: -1 }).limit(10)`.
   - **Why two separate `Order` indexes are proposed:** MongoDB can only use `{ orderStatus: 1, createdAt: -1 }` efficiently when `orderStatus` is in the filter; an unfiltered `.sort({ createdAt: -1 })` cannot use `{ orderStatus: 1, createdAt: -1 }` for ordered scan without scanning every `orderStatus` prefix.
   - **Proposed Index 2 (`Order` — status-filtered):** `orderSchema.index({ orderStatus: 1, createdAt: -1 });`
   - **Proposed Index 3 (`Order` — unfiltered recent sort):** `orderSchema.index({ createdAt: -1 });`
3. **Path 3 (`User` password reset lookup):** `authController.js` (`resetPassword`) queries `User.findOne({ resetPasswordToken: hashedToken, resetPasswordExpires: { $gt: Date.now() } })`.
   - **Proposed Index 4 (`User`):** `userSchema.index({ resetPasswordToken: 1 }, { sparse: true });`
4. **Path 4 (`Review` homepage featured feed):** `reviewController.js:43` queries `Review.find({ isApproved: true }).sort({ createdAt: -1 })`.
   - **Proposed Index 5 (`Review`):** `reviewSchema.index({ isApproved: 1, createdAt: -1 });`

All 5 proposed indexes are non-unique and remain **deferred** until remediation approval.
