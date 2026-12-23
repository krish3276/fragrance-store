# Phase 5.3A — Final Database Isolation Verification

**Project:** Aurelia — Maison de Parfum  
**Location:** `E:\fragrance-store`  
**Date:** 2026-12-23  
**Mode:** Read-Only Verification (No Code or Database Modifications)

---

## 1. Mongoose Selected Database Names

Verified directly via `mongoose.connect(...)` and `mongoose.connection.name` (without printing connection strings, credentials, or modifying/dropping/seeding any records):

| Environment | Variable | `mongoose.connection.name` |
|---|---|---|
| Normal Development Backend | `MONGO_URI` | `test` |
| Isolated E2E / Test Backend | `TEST_MONGO_URI` | `perfume_store_test` |

- **Databases Differ:** `true` (`test` !== `perfume_store_test`).

---

## 2. `dbName` Override & Fallback Protection Check

1. **`Backend/config/db.js`:** Calls `await mongoose.connect(process.env.MONGO_URI)` with no `{ dbName: ... }` option, so Mongoose uses the URI's selected database directly (`test` for dev, `perfume_store_test` for E2E).
2. **`Backend/scripts/startE2eServer.js`:**
   - Reads `TEST_MONGO_URI` and `MONGO_URI` from `Backend/.env`.
   - **Fails fast** (`process.exit(1)`) if `TEST_MONGO_URI` is empty/missing or if `testUri === devUri`.
   - Explicitly assigns `process.env.MONGO_URI = testUri` **before** requiring `../server`, preventing any silent fallback to the development `test` database.
   - Note: A stricter guard comparing resolved `mongoose.connection.name` or normalized URI could be added in a future enhancement, though `TEST_MONGO_URI` and `MONGO_URI` already point to distinct databases (`perfume_store_test` vs `test`).

---

## 3. Confirmation

- Zero application files were modified.
- Zero database records were dropped, reset, seeded, or altered during this verification.
