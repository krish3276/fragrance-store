# AUD-BE-01 — Express 5 Query Sanitization Investigation Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa` (`HEAD`: `ba28e4f`)  
**Issue:** `AUD-BE-01` — Express 5 `req.query` sanitization is a no-op  
**Date:** 2026-12-28  
**Mode:** Read-Only Investigation (no source files modified)

---

## 1. Root Cause Confirmation

**CONFIRMED.** Mutating `req.query` in-place inside `sanitizeMiddleware` (`Backend/Middleware/sanitizeMiddleware.js:31`) does **not** persist in Express `5.3.0`.

### Live Empirical Reproduction Output
Executed against a minimal Express `5.3.0` app mounting the actual `./Middleware/sanitizeMiddleware`:

```text
?search=oud&page=2&limit=12   => {"queryParser":"simple","query":{"search":"oud","page":"2","limit":"12"}}
?search[%24ne]=oud            => {"queryParser":"simple","query":{"search[$ne]":"oud"}}
?%24where=1                   => {"queryParser":"simple","query":{"$where":"1"}}
?a.b=1                        => {"queryParser":"simple","query":{"a.b":"1"}}
?__proto__[polluted]=1        => {"queryParser":"simple","query":{"__proto__[polluted]":"1"}}
?filter[price][%24gt]=100     => {"queryParser":"simple","query":{"filter[price][$gt]":"100"}}
```

**Why this happens (two compounding facts):**
1. **Express 5 getter semantics:** `Backend/node_modules/express/lib/request.js:230-241` defines `req.query` via `defineGetter(req, 'query', ...)`, invoking `queryparse(parse(this).query)` on **every** property access and returning a brand-new object each time. `sanitizeInPlace(req.query)` mutates a throwaway object and discards it immediately.
2. **Express 5 default query parser is `"simple"`:** `app.get("query parser")` is `"simple"` (Node's built-in `querystring.parse`), which produces **flat** key/value pairs rather than nested `qs` objects. Bracket syntax like `search[$ne]=oud` therefore stays a literal flat key `"search[$ne]"` instead of `{ search: { $ne: "oud" } }`.

*(Note: `req.body` and `req.params` are normal mutable objects and are sanitized properly by `sanitizeMiddleware`.)*

---

## 2. Relevant Source Files & Line Numbers

- **`Backend/package.json:21`** — `"express": "^5.3.0"`.
- **`Backend/node_modules/express/lib/request.js:230-241`** — `defineGetter(req, 'query', ...)` re-parses query string on every access.
- **`Backend/Middleware/sanitizeMiddleware.js:30-34`** — calls `sanitizeInPlace(req.body)`, `sanitizeInPlace(req.query)` *(no-op)*, `sanitizeInPlace(req.params)`.
- **`Backend/server.js:39, 76`** — initializes `const app = express()` (no custom `"query parser"` set) and mounts `app.use(sanitizeMiddleware)` globally after `express.json({ limit: "200kb" })`.
- **`Backend/tests/integration.test.js:925-940`** — tests `sanitizeInPlace(payload)` directly on a plain object, and only asserts HTTP `200` on `GET /api/products?search[$ne]=oud` (never verifying that `req.query` was actually sanitized).

---

## 3. Current Request-Processing Flow

```text
HTTP Request
  -> helmet() -> cors() -> express.raw(webhook) -> express.json({ limit: "200kb" })
  -> sanitizeMiddleware:
       - sanitizeInPlace(req.body)    [PERSISTS]
       - sanitizeInPlace(req.query)   [DISCARDED — getter returns fresh object]
       - sanitizeInPlace(req.params)  [PERSISTS]
  -> Route handler / Controller accesses req.query
       - Express getter runs querystring.parse(rawQuery) again
       - Controller receives UNSANITIZED object (currently mitigated only by
         per-controller parseSingleString/parseEnumParam/parseBooleanParam/ObjectId checks)
```

---

## 4. Query Parameters That Must Remain Functional

Scanned across all 7 controllers referencing `req.query` (approx. 65 lines):
- **Pagination:** `page`, `limit` (`couponController`, `orderController`, `productController`, `reviewController`, `storefrontController`, `userController`, `dashboardController`).
- **Search:** `search` (`productController`, `orderController`, `userController`).
- **Sorting:** `sort` (`productController`).
- **Filtering:** `category`, `collection`, `gender`, `family`, `minPrice`, `maxPrice`, `stockStatus`, `orderStatus`, `paymentStatus`, `paymentMethod`, `userId`, `productId`, `status`, `role`, `days`, `lowStockThreshold`, `token` (unsubscribe).
- **Boolean flags:** `isActive`, `isFeatured`, `isApproved`, `isSubscribed`.
- **Repeated params:** e.g. `?page=1&page=2` (which `parseSingleString` / `parsePagination` intentionally reject as arrays!).

---

## 5. Recommended Minimal Fix & Alternatives

| Option | Approach | Pros | Cons |
|---|---|---|---|
| **Option 1 (Recommended)** | Configure Express's built-in hook in `Backend/server.js`: `app.set("query parser", createSanitizedQueryParser())` wrapping Node's built-in `querystring.parse` and running `sanitizeInPlace` on the parsed object before returning it. | **Single 5-line change**; zero controller edits; zero new dependencies; guarantees **every** `req.query` read anywhere in Express is sanitized; preserves exact `"simple"` parser behavior (incl. repeated params becoming arrays). | Runs `sanitizeInPlace` on each `req.query` read (negligible for small query strings). |
| **Option 2** | Attach `req.sanitizedQuery` in `sanitizeMiddleware` and update all 7 controllers + `utils/pagination.js`. | Runs once per request. | Touches ~65 lines across 8 files; easy for future code to accidentally read raw `req.query`. |

**Recommendation:** **Option 1** (`app.set("query parser", ...)`), plus removing the dead `sanitizeInPlace(req.query)` call from `sanitizeMiddleware.js:31` and updating its doc comment.

### Compatibility Risks & Edge Cases
- **None expected for valid parameters:** None of Aurelia's legitimate query param names start with `$`, contain `.`, or match `__proto__`/`constructor`/`prototype`.
- **Repeated query params (`?role=admin&role=customer`):** `querystring.parse` still returns arrays, so existing repeated-param rejection (`400`) keeps working unchanged.
- **Bracket-literal keys under `"simple"` parser (e.g., `search[$ne]=oud`):** Parsed as flat string key `"search[$ne]"` (cannot become a MongoDB operator object). `sanitizeInPlace` intentionally strips keys starting with `$`, containing `.`, or matching prototype keys; flat `"search[$ne]"` is harmless unless a controller ever switches to `"extended"` (`qs`) parsing (at which point `sanitizeInPlace` recursively strips nested `$ne` too). Document this accurately in the test!

---

## 6. Exact Integration Tests Needed

Send real HTTP requests through the Express `app` (e.g., a test-only probe route or inspecting actual controller input in `Backend/tests/`):
1. **Normal params preserved:** `?search=oud&page=2&limit=12&sort=price_asc&isActive=true` → controller receives all exact values.
2. **Repeated params preserved as arrays:** `?role=admin&role=customer` → array passed through so controller returns `400`.
3. **Top-level MongoDB operator keys stripped:** `?$where=1&$ne=x` → controller receives `{}`.
4. **Dotted keys stripped:** `?a.b=1&user.role=admin` → controller receives `{}`.
5. **Prototype-pollution keys stripped:** `?__proto__=x&constructor=y&prototype=z` → controller receives `{}` (and `Object.prototype` is unpolluted).
6. **Bracket syntax:** `?search[%24ne]=oud` and `?filter[price][%24gt]=100` → confirm flat-string behavior under `"simple"` parser (never parsed into nested `{ $ne: ... }` / `{ $gt: ... }` objects).
7. **Recursive unit coverage:** Confirm `sanitizeInPlace` still strips nested `$ne`/`$gt`/dotted/proto keys if nested objects are supplied.

---

## 7. Small-Step Implementation Plan (Not Yet Executed)

1. Export a small helper `parseSanitizedQuery(str)` in `Backend/Middleware/sanitizeMiddleware.js` using Node's `node:querystring` (`parse(str)`) + `sanitizeInPlace(parsed)`, and remove the dead `sanitizeInPlace(req.query)` call.
2. Register `app.set("query parser", parseSanitizedQuery)` in `Backend/server.js` right after `const app = express()`.
3. Add real HTTP integration tests covering cases 1–7 above.
4. Run `Backend/tests/integration.test.js` (isolated `TEST_MONGO_URI`) and `Backend/tests/envValidation.test.js` / unit tests to verify zero regressions.

---

*Stopped after creating this investigation report. No source files were modified.*
