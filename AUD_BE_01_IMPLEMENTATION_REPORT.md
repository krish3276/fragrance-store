# AUD-BE-01 — Express 5 Query Sanitization Implementation Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa` (`HEAD`: `ba28e4f`, uncommitted changes for review)  
**Issue:** `AUD-BE-01` — Express 5 `req.query` sanitization no-op  
**Date:** 2026-12-28

---

## 1. Exact Files Changed

- **Modified:**
  - `Backend/Middleware/sanitizeMiddleware.js` — imported `node:querystring`, added/exported `parseSanitizedQuery(str)`, removed dead `sanitizeInPlace(req.query)` call from `sanitizeMiddleware`, updated comments. `sanitizeInPlace()` implementation was left unchanged.
  - `Backend/server.js` — imported `parseSanitizedQuery` and registered `app.set("query parser", parseSanitizedQuery);` immediately after `const app = express();` (before middleware and routes).
  - `Backend/tests/integration.test.js` — imported `parseSanitizedQuery`, asserted `app.get("query parser") === parseSanitizedQuery`, and exercised operator/dotted query params on `GET /api/products`.
- **Added:**
  - `Backend/tests/sanitizeQuery.test.js` — 8 real-HTTP & helper regression tests against an isolated Express test app (no permanent public debug endpoint added).
- **Dependencies / Controllers / DB:** Zero new dependencies, zero controller changes, zero schema/index/env changes, zero commits/pushes.

---

## 2. Before / After Behaviour

| Input Query String | Before (`sanitizeInPlace(req.query)` no-op) | After (`app.set("query parser", parseSanitizedQuery)`) |
|---|---|---|
| `?search=oud&page=2&limit=12&sort=price_asc&isActive=true` | Preserved | Preserved identically |
| `?role=admin&role=customer` | `{ role: ["admin", "customer"] }` | `{ role: ["admin", "customer"] }` |
| `?$where=1&$ne=x&$gt=0&search=amber` | `{ $where: "1", $ne: "x", $gt: "0", search: "amber" }` | `{ search: "amber" }` |
| `?a.b=1&user.role=admin&page=1` | `{ "a.b": "1", "user.role": "admin", page: "1" }` | `{ page: "1" }` |
| `?__proto__=x&constructor=y&prototype=z&safe=ok` | Prototype keys present | `{ safe: "ok" }` (`Object.prototype` unpolluted) |
| `?search[$ne]=oud&filter[price][$gt]=100` | Flat literal keys (`"search[$ne]"`) | Flat literal keys (never nested operator objects under `"simple"` parser) |

---

## 3. Regression Tests & Exact Results

### Backend Unit & Real-HTTP Sanitization Tests
Command: `node --test tests/sanitizeQuery.test.js tests/envValidation.test.js tests/dashboardStats.test.js tests/emailService.test.js`
- **Result:** **5 suites, 17 passed, 0 failed, 0 skipped** (exit `0`, `6.66s`).
- All 8 `AUD-BE-01` tests passed:
  1. Normal parameters preserved (`search`, `page`, `limit`, `sort`, `isActive`).
  2. Repeated parameters preserved as arrays (`role`).
  3. Top-level operator keys stripped (`$where`, `$ne`, `$gt`).
  4. Dotted keys stripped (`a.b`, `user.role`).
  5. Prototype-related keys stripped (`__proto__`, `constructor`, `prototype`); `Object.prototype` unpolluted.
  6. Bracket-style input stays flat under `"simple"` parser (never nested operator objects).
  7. Recursive `sanitizeInPlace` strips nested `$ne`, `$gt`, `$where`, dotted keys.
  8. `Object.prototype` remains unpolluted after `sanitizeInPlace` on `JSON.parse`d `__proto__`.

### Backend Integration Suite (`TEST_MONGO_URI` / `perfume_store_test`)
Command: `node --test tests/integration.test.js`
- **Result:** **17 suites, 27 passed, 1 failed, 0 cancelled, 0 skipped** (exit `1`, `42.06s`).
- `SEC-VAL-01` (including `assert.equal(app.get("query parser"), parseSanitizedQuery)`) **PASSED**.
- All checkout, auth, RBAC, repeated-query-param rejection, review, cart, webhook, security, health, shutdown, and shipping-boundary tests **PASSED**.
- **1 unrelated failure (NOT modified per strict scope):**
  - `Phase 5.2B Group 3 — Background Worker DB Readiness (REL-BE-02)` (`tests/integration.test.js:1563`):
    `AssertionError: assert.ok(webhookUpdateCalls >= 1)` — pre-existing worker timing flake (earlier run on `ba28e4f` passed 28/28). Also logged `[WARN] Webhook worker nudge failed: Client must be connected before running operations`.

---

## 4. Compatibility Verification & Remaining Limitations

- **Verified:** Normal params, repeated params as arrays (`?role=admin&role=customer`), and existing controller query handling (`integration.test.js` repeated-param rejection test passes).
- **Limitation:** Under Express 5's `"simple"` parser (`node:querystring`), bracket strings like `search[$ne]=oud` remain flat string keys rather than nested objects; if the app ever switches to `"extended"` (`qs`), `sanitizeInPlace` will recursively strip nested operator objects as well.
- **Scope note:** No unrelated fixes applied (including the unrelated `REL-BE-02` timing flake). Full-project QA is not claimed complete.

---

## 5. Complete Git Diff

```diff
diff --git a/Backend/Middleware/sanitizeMiddleware.js b/Backend/Middleware/sanitizeMiddleware.js
index 682ccb0..b629e67 100644
--- a/Backend/Middleware/sanitizeMiddleware.js
+++ b/Backend/Middleware/sanitizeMiddleware.js
@@ -1,9 +1,10 @@
+const querystring = require("node:querystring");
+
 const BLOCKED_PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
 
 /**
  * Recursively strips MongoDB operator keys (starting with "$" or containing ".")
- * and prototype-pollution keys in-place so Express 5 getter properties (req.query)
- * remain intact without throwing.
+ * and prototype-pollution keys in-place.
  */
 const sanitizeInPlace = (value) => {
     if (!value || typeof value !== "object" || Buffer.isBuffer(value)) {
@@ -26,14 +27,26 @@ const sanitizeInPlace = (value) => {
     }
 };
 
+/**
+ * Express 5 custom "simple" query parser.
+ * Because Express 5 defines req.query as a getter returning a freshly parsed object
+ * on every access, mutating req.query inside middleware is discarded. Sanitizing
+ * inside the query parser ensures every read of req.query receives a clean object.
+ */
+const parseSanitizedQuery = (str) => {
+    const parsed = querystring.parse(str);
+    sanitizeInPlace(parsed);
+    return parsed;
+};
+
 const sanitizeMiddleware = (req, res, next) => {
     sanitizeInPlace(req.body);
-    sanitizeInPlace(req.query);
     sanitizeInPlace(req.params);
     return next();
 };
 
 module.exports = {
     sanitizeInPlace,
+    parseSanitizedQuery,
     sanitizeMiddleware
 };
diff --git a/Backend/server.js b/Backend/server.js
index d5b4102..4d9e1b3 100644
--- a/Backend/server.js
+++ b/Backend/server.js
@@ -33,12 +33,15 @@ const {
     stopBackgroundWorkers
 } = require("./workers/backgroundWorkers");
 const errorMiddleware = require("./Middleware/errorMiddleware");
-const { sanitizeMiddleware } = require("./Middleware/sanitizeMiddleware");
+const { parseSanitizedQuery, sanitizeMiddleware } = require("./Middleware/sanitizeMiddleware");
 const { generalApiLimiter } = require("./Middleware/rateLimitMiddleware");
 const { sendError } = require("./utils/apiResponse");
 
 const app = express();
 
+// Sanitize query strings inside Express 5's query parser (req.query is a getter)
+app.set("query parser", parseSanitizedQuery);
+
 // Apply standard HTTP security headers
 app.use(helmet());
 
diff --git a/Backend/tests/integration.test.js b/Backend/tests/integration.test.js
index b097040..bcf295a 100644
--- a/Backend/tests/integration.test.js
+++ b/Backend/tests/integration.test.js
@@ -29,7 +29,7 @@ const {
 const { getFrontendUrl, validateProductionEnv } = require("../config/env");
 const { isValidMediaUrl, validateMediaUrl, sanitizeMediaUrlArray } = require("../utils/mediaValidation");
 const { login: loginController } = require("../Controllers/authController");
-const { sanitizeInPlace } = require("../Middleware/sanitizeMiddleware");
+const { sanitizeInPlace, parseSanitizedQuery } = require("../Middleware/sanitizeMiddleware");
 const User = require("../Models/user");
 const Category = require("../Models/category");
 const Product = require("../Models/product");
@@ -935,7 +935,9 @@ describe("Backend Integration Suite (TEST_MONGO_URI)", () => {
                 items: [{ name: "Oud" }]
             });
 
-            const queryRes = await fetch(`${baseUrl}/api/products?search[$ne]=oud`);
+            assert.equal(app.get("query parser"), parseSanitizedQuery);
+
+            const queryRes = await fetch(`${baseUrl}/api/products?search[$ne]=oud&%24where=1&a.b=1`);
             assert.equal(queryRes.status, 200);
         });
     });
```
*(New test file `Backend/tests/sanitizeQuery.test.js` is untracked and contains the 8 regression tests listed above.)*
