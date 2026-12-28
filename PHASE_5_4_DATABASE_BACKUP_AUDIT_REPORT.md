# Phase 5.4 — Database & Backup Audit Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Date:** 2026-12-24  
**Mode:** Audit-First (no source code, schema, `.gitignore`, or production data modified)

---

## Correction Summary (Audit Review)

- **DB-BKP-01:** Separated unverified current recovery capabilities from proposed RPO/RTO targets and aligned Atlas tier references with `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md` (M0, Flex, M10+).
- **DB-IDX-01:** Clarified **4 observed unindexed query paths (`COLLSCAN`)** vs. **5 proposed index definitions** (including two separate `Order` indexes for filtered vs. unfiltered `createdAt: -1` sorts).
- **DB-CFG-01:** Clarified the distinct roles of `serverSelectionTimeoutMS` and `socketTimeoutMS` in `Backend/config/db.js`.
- **DB-SEC-01:** Reviewed `.gitignore` coverage across `.json`, `.bson`, `.archive`, and `.gz` backup files and noted existing `Backend/scripts/backups/taxonomy-backup-*.json`.
- **DB-CFG-02:** Reclassified from Low severity to **Informational** as an operational deployment hygiene note.

---

## 1. Executive Summary

A comprehensive audit of database configuration, Mongoose schemas, index coverage, query/transaction reliability, backup strategy, restore feasibility, and database privacy was performed across `Backend/config/`, `Backend/Models/`, `Backend/Controllers/`, `Backend/utils/`, `Backend/scripts/`, and `frontend/e2e/helpers/e2eDb.js`.

- **Strengths verified:** Atomic checkout transactions (`runInTransaction`), atomic `$elemMatch` + `$inc` stock deduction, partial unique index preventing concurrent pending Razorpay orders, `select: false` on `User.password`, `resetPasswordToken`, `resetPasswordExpires`, `razorpaySignature`, and `creationAttemptId`, plus strict `TEST_MONGO_URI` isolation in `startE2eServer.js` and `e2eDb.js`.
- **Key gaps identified:** No automated full-database backup or verified restore (`mongodump`/`mongorestore` not installed locally), 4 unindexed query paths (`COLLSCAN`) mapped to 5 proposed indexes, missing explicit `serverSelectionTimeoutMS`/`socketTimeoutMS` and Mongoose connection lifecycle listeners in `Backend/config/db.js`, missing `.gitignore` exclusions for dump files, and missing `Number.isInteger` validators on `variant.stock`, `cartItem.quantity`, and `review.rating`.

---

## 2. Scope & Files Inspected

- **Configuration & Lifecycle:** `Backend/config/db.js`, `Backend/config/env.js`, `Backend/utils/transaction.js`, `Backend/scripts/startE2eServer.js`, `frontend/e2e/helpers/e2eDb.js`, `.gitignore`
- **All 18 Mongoose Models:** `user.js`, `product.js`, `category.js`, `collection.js`, `cart.js`, `wishlist.js`, `order.js`, `review.js`, `coupon.js`, `couponUsage.js`, `stockAlert.js`, `webhookEvent.js`, `paymentAnomaly.js`, `siteContent.js`, `storeSettings.js`, `counter.js`, `contactMessage.js`, `newsletterSubscriber.js`
- **Controllers & Scripts:** `orderController.js`, `dashboardController.js`, `productController.js`, `categoryController.js`, `couponController.js`, `reviewController.js`, `cartController.js`, `authController.js`, `Backend/scripts/backups/`

---

## 3. Findings Grouped by Severity

### High Severity

#### `DB-BKP-01` — No Automated Database Backup or Verified Restore Capability
- **Severity:** High
- **Affected Component:** `Backend/scripts/backups/`, MongoDB Atlas cluster configuration
- **Evidence:** `Backend/scripts/backups/` contains only a one-off migration snapshot (`taxonomy-backup-2026-12-14T06-07-24-314Z.json`). No automated full-database backup job exists in code, `mongodump`/`mongorestore` CLI tools are not installed on the local environment, and Atlas Cloud Backup / PITR status cannot be verified without Atlas console access.
- **Risk:** Verified RPO/RTO is currently **none** (compared to proposed targets of `<= 24h` RPO with daily snapshots or `<= 5m` with M10+ PITR, and `<= 60m` RTO). Accidental corruption or bad migrations could cause unrecoverable data loss.
- **Recommended Correction:** Configure Atlas backups appropriate to the chosen tier (M0 manual encrypted `mongodump`, Flex daily snapshots, or M10+ Cloud Backup + PITR) with failure alerts, and complete an isolated restore drill per `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md`.
- **Status:** Deferred (awaiting audit review & Atlas account configuration).

### Medium Severity

#### `DB-IDX-01` — Four Unindexed Query Paths (`COLLSCAN`) Requiring Five Proposed Indexes
- **Severity:** Medium
- **Affected Files:** `Backend/Models/product.js`, `Backend/Models/order.js`, `Backend/Models/user.js`, `Backend/Models/review.js`
- **Evidence:** `explain("executionStats")` against `perfume_store_test` confirmed `COLLSCAN` on 4 active controller query paths:
  1. `Product.find({ isActive: true, collections: ... })` (`COLLSCAN`, `docsExamined: 3`)
  2. `Order.find({ orderStatus: "Pending" }).sort({ createdAt: -1 })` (`PROJECTION_DEFAULT -> SORT -> COLLSCAN`)
  3. `User.findOne({ resetPasswordToken: ... })` (`LIMIT -> PROJECTION_SIMPLE -> COLLSCAN`, `docsExamined: 1`)
  4. `Review.find({ isApproved: true }).sort({ createdAt: -1 })` (`SORT -> COLLSCAN`)
- **Risk:** Latency degrades linearly with collection growth and triggers in-memory `SORT` limits on unfiltered/filtered admin orders and featured reviews.
- **Recommended Correction:** Add the **5 proposed non-unique indexes** (`Product`: `{ collections: 1, isActive: 1 }`; `Order`: `{ orderStatus: 1, createdAt: -1 }` AND `{ createdAt: -1 }`; `User`: `{ resetPasswordToken: 1 }` sparse; `Review`: `{ isApproved: 1, createdAt: -1 }`). See `PHASE_5_4_DATABASE_INDEX_AUDIT.md`.
- **Status:** Deferred.

#### `DB-CFG-01` — Missing Explicit Mongoose Connection Timeouts & Lifecycle Event Logging
- **Severity:** Medium
- **Affected File:** `Backend/config/db.js` (lines 1–13)
- **Evidence:** `connectDB` calls `await mongoose.connect(process.env.MONGO_URI);` with default driver timeouts and registers no `mongoose.connection.on("error" | "disconnected" | "reconnected")` handlers.
- **Technical Distinction:**
  - `serverSelectionTimeoutMS` controls how long the driver waits to discover/select an eligible MongoDB server (e.g., primary during failover) before failing fast (recommended: `10000` ms).
  - `socketTimeoutMS` controls how long an already-established TCP socket waits for a single network read/write operation before timing out (recommended: `45000` ms).
- **Risk:** Without explicit `serverSelectionTimeoutMS` and `socketTimeoutMS`, server selection or stalled sockets can exceed frontend Axios's 20s timeout and leave disconnects unlogged.
- **Recommended Correction:** Pass explicit `serverSelectionTimeoutMS` and `socketTimeoutMS` options in `connectDB` and attach safe connection-state event listeners (never logging the URI or credentials).
- **Status:** Deferred.

#### `DB-SEC-01` — `.gitignore` Does Not Exclude Database Backup / Dump Artifacts
- **Severity:** Medium
- **Affected File:** `.gitignore`, `Backend/scripts/backups/`
- **Evidence:** `.gitignore` ignores `.env*` and `*.log`, but does not ignore `.archive`, `.gz`, `.bson`, or `Backend/scripts/backups/*.json` (and `Backend/scripts/backups/taxonomy-backup-2026-12-14T06-07-24-314Z.json` is currently present in the directory).
- **Risk:** Future manual exports (`.json`, `.bson`, `.archive`, `.gz`) placed in `Backend/scripts/backups/` or the workspace could be accidentally committed to Git.
- **Recommended Correction:** Add ignore rules for `*.archive`, `*.archive.gz`, `*.bson`, `*.gz`, and `Backend/scripts/backups/` dump files in `.gitignore`, and store all database backups outside the repository in encrypted storage.
- **Status:** Deferred.

### Low Severity

#### `DB-SCH-01` — Missing Integer Validators on `variant.stock`, `cartItem.quantity`, and `review.rating`
- **Severity:** Low
- **Affected Files:** `Backend/Models/product.js:24-29`, `Backend/Models/cart.js:14-19`, `Backend/Models/review.js:16-21`
- **Evidence:** Monetary fields enforce `Number.isInteger`, whereas `variantSchema.stock`, `cartItemSchema.quantity`, and `reviewSchema.rating` only enforce `min`/`max` bounds.
- **Risk:** Direct model writes or bypassed controller validation could persist fractional values (e.g., `1.5`).
- **Recommended Correction:** Add `validate: { validator: Number.isInteger, message: ... }` to `stock`, `quantity`, and `rating`.
- **Status:** Deferred.

### Informational

#### `DB-CFG-02` — Operational Note on `TEST_MONGO_URI` in Production Environments
- **Severity:** Informational (reclassified from Low; `startE2eServer.js` and `e2eDb.js` already enforce `TEST_MONGO_URI !== MONGO_URI` and block `test`)
- **Affected File:** `Backend/config/env.js`
- **Evidence:** `validateProductionEnv()` validates required production variables (`MONGO_URI`, etc.) without checking `TEST_MONGO_URI`, because `TEST_MONGO_URI` is only consumed by test scripts.
- **Guidance:** Operational deployment checklists should ensure `TEST_MONGO_URI` is never configured in production hosting environments.
- **Status:** Informational / Deferred.

#### `DB-QRY-01` — Transaction, Concurrency, and Dashboard Query Assessment
- **Affected Files:** `Backend/Controllers/orderController.js`, `Backend/utils/transaction.js`, `Backend/Controllers/dashboardController.js`
- **Evidence:** Checkout uses `runInTransaction` (`maxRetries: 3`), atomic `Product.findOneAndUpdate` (`stock: { $gte: item.quantity }`), atomic `Coupon.findOneAndUpdate` (`$expr: { $lt: ["$usedCount", "$usageLimit"] }`), partial unique index on pending Razorpay orders, and post-order `selectivelyClearCart` inside the transaction. `dashboardController.js` bounds `lowStockVariants` (`$limit: 50`) and `recentOrders` (`limit(10)`) with explicit projections. Multi-document transactions require a replica set (standard on Atlas M0/Flex/M10+).

---

## 4. Safe Backup & Restore Verification Status (Group F)

- **Blocker:** `mongodump` and `mongorestore` are not installed locally, and Atlas backup tiers require Atlas console access.
- **Safety:** No backup, restore, or drop command was executed. See `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md`.

---

## 5. Tests Executed & Exact Results

- **Read-Only Query Explain Plans (`perfume_store_test`):** Confirmed `IXSCAN` on `Product.slug` and `Order(user, createdAt)`, and `COLLSCAN` on the 4 paths in `DB-IDX-01`.
- **Backend Integration Suite (`Set-Location e:\fragrance-store\Backend; npm test`):** **28 passed, 0 failed, 0 skipped** (`17 suites`, `27574.54ms`).

---

## 6. Recommended Remediation Order

1. **P1 (Operational):** Configure MongoDB Atlas backups + alerts and execute an isolated restore verification drill (`PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md`).
2. **P2 (Performance):** Add the 5 proposed indexes for the 4 observed `COLLSCAN` paths (`PHASE_5_4_DATABASE_INDEX_AUDIT.md`).
3. **P3 (Reliability & Privacy):** Add `serverSelectionTimeoutMS`/`socketTimeoutMS` + lifecycle logging in `Backend/config/db.js` (`DB-CFG-01`) and update `.gitignore` for dump artifacts (`DB-SEC-01`).
4. **P4 (Schema Hardening):** Add `Number.isInteger` validators to `variant.stock`, `cartItem.quantity`, and `review.rating` (`DB-SCH-01`).
