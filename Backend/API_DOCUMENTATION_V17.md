# Perfume E-Commerce Backend API Architecture & Documentation (V17)

## 1. Current State vs. Proposed Architecture

### Confirmed Existing Functionality (Inspected in Codebase)
- **Server (`Backend/server.js`):** Express 5 app with CORS (`http://localhost:5173`), `express.json()`, and `/api/auth` mounted.
- **Database Models (`Backend/Models/`):** All 9 Mongoose schemas are implemented and tested: `User`, `Product`, `Category`, `Collection`, `Cart`, `Wishlist`, `Order`, `Review`, `Coupon`.
- **Auth Routes (`Backend/routes/authRoutes.js`):**
  - `POST /api/auth/signup` — Creates a `User` (defaults `role` to `"customer"`).
  - `POST /api/auth/login` — Verifies password and returns `{ success, message, token, user: { id, name, email } }`.
  - `GET /api/auth/profile` — Protected by `authMiddleware`, returns `{ success, message, user }`.
- **Naming & Casing Note:** Existing folders/files use mixed casing (`Models/`, `Controllers/`, `Middleware/authmiddleware.js`, `routes/`). Standardize imports and file casing (e.g., `authMiddleware.js`) before Linux deployment to avoid case-sensitive module-resolution errors.
- **Known Existing Gaps:**
  - `authController.js` (`login`) does not check `user.isActive`, and `signup`/`login` do not return `role` or follow a unified `data` envelope.
  - `authmiddleware.js` sets `req.userId` from JWT without checking whether the user still exists, `isActive === true`, or `tokenVersion` matches.
  - `adminMiddleware` and `errorMiddleware` do not exist yet.

---

## 2. Standardized Response & Error Conventions

All existing and new endpoints will use a single consistent JSON envelope.

### Standard Success Envelope
```json
{
  "success": true,
  "message": "Human-readable status message",
  "data": {},
  "meta": {
    "page": 1,
    "limit": 12,
    "total": 48,
    "totalPages": 4
  }
}
```
*(Omit `meta` on non-paginated endpoints; `data` is `null` when no payload is needed, such as `DELETE` confirmations.)*

### Standard Error Envelope
```json
{
  "success": false,
  "message": "Human-readable error summary",
  "errorCode": "INSUFFICIENT_STOCK",
  "errors": [
    { "field": "quantity", "message": "Only 3 units left in stock" }
  ]
}
```
*(Omit `errors` when not a field-level validation error.)*

### HTTP Status Codes
- `200 OK` — Read, update, or action succeeded
- `201 Created` — Resource created
- `202 Accepted` — Payment authorized and awaiting asynchronous capture via webhook
- `400 Bad Request` — Validation error, invalid ObjectId, insufficient stock, or invalid/expired coupon
- `401 Unauthorized` — Missing, invalid, expired, or invalidated JWT (`tokenVersion` mismatch)
- `403 Forbidden` — Account deactivated (`isActive: false`), insufficient role (`role !== "admin"`), forbidden payment override, or resource ownership mismatch
- `404 Not Found` — Resource does not exist
- `409 Conflict` — Duplicate unique key (`email`, `slug`, `variants.sku`, `orderNumber`, `code`, `(user, product)` review) or invalid state transition
- `429 Too Many Requests` — Rate limit exceeded
- `500 Internal Server Error` — Unhandled server error
- `503 Service Unavailable` — Transient concurrent lock (e.g., active in-flight webhook worker)

### Monetary, Pagination, Sorting & Access Conventions
- **Currency (Strict Safe-Integer Paise Storage):** All monetary schema fields and API payloads are stored, calculated, and transmitted strictly as **safe integer paise** (`Number.isSafeInteger(val) && val >= 0`):
  - `Product.variants[].price`
  - `Coupon.minimumOrderAmount`, `Coupon.maxDiscount`, and `Coupon.discountValue` *(safe integer paise when `discountType === "fixed"`; numeric percentage `> 0 && <= 100` when `discountType === "percentage"`)*
  - `Order.items[].unitPrice`, `Order.items[].totalPrice`, `Order.subtotal`, `Order.discount`, `Order.shippingCharge`, `Order.totalAmount`, `Order.paymentDetails.refundAmount`
  - `StoreSettings.defaultShippingCharge`, `StoreSettings.freeShippingThreshold`
  - `PaymentAnomaly.expectedAmount`, `PaymentAnomaly.capturedAmount`
  - **Frontend vs. Backend:** The backend never stores floating-point rupees; the frontend converts integer paise to rupees for display only (e.g., `149900` → `₹1,499.00`).
- **Pagination & Sorting Safeguards:** All paginated endpoints enforce `page >= 1` (default `1`) and `1 <= limit <= 50` (default `12`). All `sort` query parameters must be validated against an explicit per-module whitelist (e.g., `newest`, `price_asc`, `price_desc`, `name_asc`), rejecting unknown values with `400` or falling back to default.
- **Production CORS Configuration:** Replace hardcoded `http://localhost:5173` in `server.js` with a `CORS_ORIGINS` environment variable allowlist (`credentials: true`), rejecting unlisted origins in production.
- **Access Levels:**
  - **Public:** No JWT required.
  - **Customer (`authMiddleware`):** Valid JWT + `User` exists + `user.isActive === true` + `decoded.tokenVersion === user.tokenVersion`.
  - **Admin (`authMiddleware` + `adminMiddleware`):** Authenticated user with `user.role === "admin"`.

---

## 3. Security, Rate Limiting & Initial Admin Plan

### 3.1 Rate Limiting (`express-rate-limit`)
> **Reverse Proxy Note:** When deploying behind a reverse proxy (Nginx, Render, Railway, Cloudflare), configure `app.set("trust proxy", 1)` in `server.js` so `express-rate-limit` identifies real client IPs rather than the proxy IP.

| Route Group | Proposed Limit | Purpose |
|---|---|---|
| `POST /api/auth/login`, `POST /api/auth/signup`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password/:token` | 10 requests / 15 min per IP | Prevent credential stuffing, brute-force attacks & reset-token guessing |
| `POST /api/payments/*` *(excluding `/api/payments/razorpay/webhook`)* | 20 requests / 15 min per IP | Protect payment order/verify endpoints |
| `POST /api/payments/razorpay/webhook` | **Excluded from rate limiting** | Razorpay retries must never be throttled with `429`; authenticated via `X-Razorpay-Signature` |
| `POST /api/contact`, `POST /api/newsletter/subscribe` | 5 requests / 15 min per IP | Prevent spam submissions |
| General `/api/*` *(excluding `/api/payments/razorpay/webhook`)* | 200 requests / 15 min per IP | General API abuse protection |

### 3.2 Secure Initial Admin Creation
- `POST /api/auth/signup` **must** hardcode `role: "customer"` and ignore any `role` field sent in `req.body`.
- No public HTTP endpoint may create an admin account.
- **Seed Script (`Backend/scripts/seedAdmin.js`):** Reads `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` from `.env`, hashes the password with `bcryptjs`, and creates the initial `role: "admin"` user only if no admin account exists (idempotent CLI script).

### 3.3 Proposed Auth, `tokenVersion` & Password Workflows
1. **`authmiddleware.js` (`tokenVersion` Invalidation & Secret Exclusion):**
   - Verify JWT signature and extract `{ id, tokenVersion }`.
   - Load `User.findById(decoded.id).select("-password -resetPasswordToken -resetPasswordExpires")` (and mark `resetPasswordToken` / `resetPasswordExpires` as `select: false` in the `User` schema so general queries—`/api/auth/profile`, `/api/users/profile`, `/api/admin/users`, `/api/admin/users/:userId`—never expose reset secrets). Reject with `401` if not found, `403` if `!user.isActive`.
   - Compare `decoded.tokenVersion !== user.tokenVersion` *(proposed `User.tokenVersion`, default `0`)*; if mismatched, reject with `401 TOKEN_INVALIDATED`.
   - Attach `req.user = user` and `req.userId = user._id`.
2. **`authController.js`:**
   - `signup`: Force `role: "customer"`, `tokenVersion: 0`, return `{ success: true, message, data: { user: { id, name, email, role } } }`.
   - `login`: Check `user.isActive` (`403 ACCOUNT_DEACTIVATED` if `false`), sign JWT with `{ id: user._id, tokenVersion: user.tokenVersion }`, return `{ success: true, message, data: { token, user: { id, name, email, role } } }`.
3. **Change-Password Workflow (`PUT /api/auth/change-password` *(Proposed)*):**
   1. Keep `authMiddleware` using `.select("-password")` so `req.user` never exposes the password hash.
   2. Inside `changePassword`, explicitly fetch the password hash from DB: `userWithPassword = await User.findById(req.userId).select("password tokenVersion isActive")` (reject `401` / `403` if missing or inactive).
   3. Verify `currentPassword` against `userWithPassword.password` via `bcrypt.compare` (`401 INVALID_CURRENT_PASSWORD` on mismatch).
   4. Validate `newPassword` (`minlength: 6`, must differ from `currentPassword`) and hash it with `bcryptjs` (`bcrypt.hash(newPassword, 10)`).
   5. Atomically update **pinned to the fetched password hash and `tokenVersion`**, and **invalidate any outstanding reset tokens**:
      ```js
      User.findOneAndUpdate(
        {
          _id: req.userId,
          password: userWithPassword.password,
          tokenVersion: userWithPassword.tokenVersion,
          isActive: true
        },
        {
          $set: { password: hashedNewPassword },
          $inc: { tokenVersion: 1 },
          $unset: { resetPasswordToken: 1, resetPasswordExpires: 1 }
        },
        { new: true }
      ).select("-password -resetPasswordToken -resetPasswordExpires")
      ```
      If `null` is returned (a concurrent `reset-password` or `change-password` modified the password or `tokenVersion` in between), reject with `409 PASSWORD_CONFLICT_RETRY` without overwriting the newer password.
   6. Sign and return a fresh JWT containing `{ id: updatedUser._id, tokenVersion: updatedUser.tokenVersion }` in `data: { token }` (never returning `password` in `req.user` or the API response; all prior JWTs are immediately invalidated).
4. **Atomic Forgot / Reset Password (`forgot-password` / `reset-password` *(Proposed)*):**
   - `forgot-password`: Generate a random raw token (`crypto.randomBytes(32).toString("hex")`), email the raw token, and store only `SHA-256(rawToken)` in `User.resetPasswordToken` with `User.resetPasswordExpires = now + 15 minutes`.
   - **Token Leakage Precautions:** Mark `resetPasswordToken` and `resetPasswordExpires` with **`select: false`** on `User` (and exclude them in explicit `.select()` projections across all auth/user/admin endpoints). Never log raw or hashed reset tokens, never include them in API responses, enforce HTTPS in production, and configure `Referrer-Policy: no-referrer` on password-reset routes/pages.
   - `reset-password`: Hash `newPassword` with `bcryptjs` **first**, then execute a **single atomic** `User.findOneAndUpdate({ resetPasswordToken: hashedToken, resetPasswordExpires: { $gt: new Date() }, isActive: true }, { $set: { password: hashedNewPassword }, $inc: { tokenVersion: 1 }, $unset: { resetPasswordToken: 1, resetPasswordExpires: 1 } }, { new: true }).select("_id")` (returning `data: null`). Concurrent requests with the same token cannot both succeed (`null` → `400 INVALID_OR_EXPIRED_TOKEN`), and `$inc: { tokenVersion: 1 }` invalidates all existing JWTs.
5. **Concurrency-Safe Last-Admin Protection (`PATCH /api/admin/users/:userId/status`):**
   - Block self-deactivation (`String(userId) === String(req.userId)` → `400`).
   - **Idempotent No-Op:** If `targetUser.isActive === isActive` (unchanged status), return `200` immediately **without** acquiring the lock or incrementing `tokenVersion`.
   - Inside a single-session MongoDB transaction (retrying on `TransientTransactionError` / `WriteConflict` or `E11000` on initial lock upsert, max 3 retries; or pre-seeded in `seedAdmin.js`), acquire a serialized lock on `Counter` (unique index `{ name: 1 }`: `Counter.findOneAndUpdate({ name: "admin_status_lock" }, { $inc: { seq: 1 } }, { upsert: true, session })`) before checking `User.countDocuments({ role: "admin", isActive: true, _id: { $ne: userId } }).session(session) >= 1` and updating `User.findByIdAndUpdate(userId, { $set: { isActive }, $inc: { tokenVersion: 1 } }, { session, new: true }).select("-password -resetPasswordToken -resetPasswordExpires")`. Concurrent deactivations serialize on the lock document so two admins cannot deactivate each other and leave zero active admins (`409 CANNOT_DEACTIVATE_LAST_ADMIN`).

---

## 4. API Modules

### Module 1: Authentication (`/api/auth`)

| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `POST` | `/api/auth/signup` | Register customer account (`role` forced to `"customer"`) | Public | Body: `{ name, email, password, phone? }` | `201`: `{ success: true, message, data: { user: { id, name, email, role } } }` |
| `POST` | `/api/auth/login` | Authenticate user & issue JWT with `tokenVersion` (checks `isActive`) | Public | Body: `{ email, password }` | `200`: `{ success: true, message, data: { token, user: { id, name, email, role } } }` |
| `GET` | `/api/auth/profile` | Fetch authenticated user's profile (excludes `password`) | Customer / Admin | Header: `Authorization: Bearer <token>` | `200`: `{ success: true, message, data: { user } }` |
| `PUT` | `/api/auth/change-password` *(Proposed)* | Verify `currentPassword`, hash `newPassword`, increment `tokenVersion`, and return fresh JWT | Customer / Admin | Body: `{ currentPassword, newPassword }` | `200`: `{ success: true, message, data: { token } }` |
| `POST` | `/api/auth/forgot-password` *(Proposed)* | Generate random reset token, store its `SHA-256` hash + 15-min expiry on `User`, and email raw token | Public | Body: `{ email }` | `200`: `{ success: true, message: "If account exists, reset instructions sent", data: null }` |
| `POST` | `/api/auth/reset-password/:token` *(Proposed)* | Hash incoming token (`SHA-256`), atomically verify & consume token, update password, and increment `tokenVersion` | Public | Params: `token`; Body: `{ newPassword }` | `200`: `{ success: true, message, data: null }` |

---

### Module 2: Users (`/api/users` & `/api/admin/users`)

#### Customer Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `PATCH` | `/api/users/profile` | Update `name` and `phone` (blocks `role`, `isActive`, `email`, `password`, `tokenVersion`) | Customer / Admin | Body: `{ name?, phone? }` | `200`: `{ success: true, message, data: { user } }` |
| `GET` | `/api/users/addresses` | List saved embedded addresses | Customer / Admin | — | `200`: `{ success: true, message, data: { addresses: [] } }` |
| `POST` | `/api/users/addresses` | Add embedded address (if `isDefault: true`, atomically unsets other `isDefault` flags in a single-session transaction) | Customer / Admin | Body: `{ fullName?, phone?, addressLine1, addressLine2?, city, state, postalCode, country?, label?, isDefault? }` | `201`: `{ success: true, message, data: { addresses: [] } }` |
| `PUT` | `/api/users/addresses/:addressId` | Update embedded address (if `isDefault: true`, atomically unsets others in a single-session transaction) | Customer / Admin | Params: `addressId`; Body: address fields | `200`: `{ success: true, message, data: { addresses: [] } }` |
| `DELETE` | `/api/users/addresses/:addressId` | Delete embedded address | Customer / Admin | Params: `addressId` | `200`: `{ success: true, message, data: { addresses: [] } }` |

#### Admin Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/admin/users` | List all users (customers & admins) with search & pagination | Admin | Query: `page?, limit?, search?, role?, isActive?` | `200`: `{ success: true, message, data: { users: [] }, meta }` |
| `GET` | `/api/admin/users/:userId` | Get user details (excludes `password`) | Admin | Params: `userId` | `200`: `{ success: true, message, data: { user } }` |
| `PATCH` | `/api/admin/users/:userId/status` | Activate or deactivate user (`isActive`); idempotent no-op if unchanged; atomically increments `tokenVersion` on actual change; **blocks admin self-deactivation** (`400`) and uses transactional `Counter` lock to **block deactivating the last active admin** (`409`) | Admin | Params: `userId`; Body: `{ isActive }` | `200`: `{ success: true, message, data: { user } }` |

---

### Module 3: Products (`/api/products` & `/api/admin/products`)

#### Customer / Public Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/products` | Browse, search, filter, and sort active products (`isActive: true`; `minPrice`/`maxPrice` match via `variants: { $elemMatch: { price: { $gte, $lte } } }`) | Public | Query: `search?, category?, collection?, gender?, fragranceFamily?, minPrice?, maxPrice?, isFeatured?, sort?, page?, limit?` | `200`: `{ success: true, message, data: { products: [] }, meta }` |
| `GET` | `/api/products/:slug` | Get active product by `slug` with populated `category`, `collections`, and dynamically aggregated `avgRating` & `totalReviews` | Public | Params: `slug` | `200`: `{ success: true, message, data: { product, avgRating, totalReviews } }` |

#### Admin Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/admin/products` | List all products (active & inactive) | Admin | Query: `page?, limit?, search?, category?, isActive?` | `200`: `{ success: true, message, data: { products: [] }, meta }` |
| `GET` | `/api/admin/products/:productId` | Get product by `_id` | Admin | Params: `productId` | `200`: `{ success: true, message, data: { product } }` |
| `POST` | `/api/admin/products` | Create product with variants & Cloudinary image URLs | Admin | Body: `{ name, slug, description, category, collections?, gender, fragranceFamily, topNotes?, middleNotes?, baseNotes?, images?, variants, isFeatured?, isActive? }` | `201`: `{ success: true, message, data: { product } }` |
| `PUT` | `/api/admin/products/:productId` | Update product details, notes, images, or add/rename variants (**rejects/strips direct `variants[].stock` overwrites on existing variants** to prevent bypassing atomic inventory rules; use the stock endpoint below) | Admin | Params: `productId`; Body: product fields | `200`: `{ success: true, message, data: { product } }` |
| `PATCH` | `/api/admin/products/:productId/variants/:variantId/stock` | Set/update variant stock safely (validates integer `stock >= 0`) | Admin | Params: `productId`, `variantId`; Body: `{ stock }` | `200`: `{ success: true, message, data: { product } }` |
| `DELETE` | `/api/admin/products/:productId` | Soft-deactivate (`isActive: false`) or delete product | Admin | Params: `productId` | `200`: `{ success: true, message, data: null }` |
| `POST` | `/api/admin/uploads/signature` *(Proposed, if signed client-side uploads)* | Generate signed Cloudinary upload parameters using server-allowlisted `type` → `folder` mapping, `allowed_formats`, and `max_file_size` | Admin | Body: `{ type: "product" \| "category" \| "collection" \| "banner" }` | `200`: `{ success: true, message, data: { timestamp, signature, apiKey, cloudName, folder } }` |

---

### Module 4: Categories (`/api/categories` & `/api/admin/categories`)

#### Customer / Public Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/categories` | List active categories | Public | — | `200`: `{ success: true, message, data: { categories: [] } }` |
| `GET` | `/api/categories/:slug` | Get active category by `slug` | Public | Params: `slug` | `200`: `{ success: true, message, data: { category } }` |

#### Admin Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/admin/categories` | List all categories | Admin | — | `200`: `{ success: true, message, data: { categories: [] } }` |
| `POST` | `/api/admin/categories` | Create category | Admin | Body: `{ name, slug, description?, image?, isActive? }` | `201`: `{ success: true, message, data: { category } }` |
| `PUT` | `/api/admin/categories/:categoryId` | Update category | Admin | Params: `categoryId`; Body: category fields | `200`: `{ success: true, message, data: { category } }` |
| `DELETE` | `/api/admin/categories/:categoryId` | Delete category (409 if referenced by products) | Admin | Params: `categoryId` | `200`: `{ success: true, message, data: null }` |

---

### Module 5: Collections (`/api/collections` & `/api/admin/collections`)

#### Customer / Public Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/collections` | List active collections | Public | — | `200`: `{ success: true, message, data: { collections: [] } }` |
| `GET` | `/api/collections/:slug` | Get active collection by `slug` | Public | Params: `slug` | `200`: `{ success: true, message, data: { collection } }` |

#### Admin Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/admin/collections` | List all collections | Admin | — | `200`: `{ success: true, message, data: { collections: [] } }` |
| `POST` | `/api/admin/collections` | Create collection | Admin | Body: `{ name, slug, description?, image?, isActive? }` | `201`: `{ success: true, message, data: { collection } }` |
| `PUT` | `/api/admin/collections/:collectionId` | Update collection | Admin | Params: `collectionId`; Body: collection fields | `200`: `{ success: true, message, data: { collection } }` |
| `DELETE` | `/api/admin/collections/:collectionId` | Soft-deactivate collection (`isActive: false`) | Admin | Params: `collectionId` | `200`: `{ success: true, message, data: { collection } }` |

---

### Module 6: Cart (`/api/cart`)

All cart items are consistently identified by `(productId, variantId)`. Prices and `subtotal` are always calculated **server-side** from `Product.variants`.

| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/cart` | Get cart with populated products, current variant prices, and server-calculated `subtotal` (normalizes any legacy duplicates using `__v` optimistic concurrency) | Customer | — | `200`: `{ success: true, message, data: { items: [], subtotal } }` |
| `POST` | `/api/cart/items` | Concurrency-safe add to cart: validates active product/variant, positive integer `quantity >= 1`, and `quantity <= variant.stock` before `$push`; upserts cart (`E11000` safe), `__v`-guarded duplicate cleanup, atomic `$elemMatch` `$inc` + `$inc: { __v: 1 }`, `$not: { $elemMatch }` `$push` + `$inc: { __v: 1 }`, retries on race/conflict | Customer | Body: `{ productId, variantId, quantity }` | `200`: `{ success: true, message, data: { items: [], subtotal } }` |
| `PATCH` | `/api/cart/items/:productId/:variantId` | Set exact item quantity (validates active product/variant, positive integer `quantity >= 1` — `0` is rejected with `400`, use `DELETE` to remove — and `quantity <= variant.stock`); merges legacy duplicates using `__v` optimistic concurrency | Customer | Params: `productId`, `variantId`; Body: `{ quantity }` | `200`: `{ success: true, message, data: { items: [], subtotal } }` |
| `DELETE` | `/api/cart/items/:productId/:variantId` | Remove all matching `(productId, variantId)` entries from cart via `$pull` + `$inc: { __v: 1 }` | Customer | Params: `productId`, `variantId` | `200`: `{ success: true, message, data: { items: [], subtotal } }` |
| `DELETE` | `/api/cart` | Clear entire cart (`$set: { items: [] }, $inc: { __v: 1 }`) | Customer | — | `200`: `{ success: true, message, data: { items: [], subtotal: 0 } }` |

---

### Module 7: Wishlist (`/api/wishlist`)

| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/wishlist` | Get wishlist populated with active products (`match: { isActive: true }`) | Customer | — | `200`: `{ success: true, message, data: { products: [] } }` |
| `POST` | `/api/wishlist/:productId` | Add active product (`isActive: true`) to wishlist (`$addToSet`; `404` if missing/inactive) | Customer | Params: `productId` | `200`: `{ success: true, message, data: { products: [] } }` |
| `DELETE` | `/api/wishlist/:productId` | Remove product from wishlist (`$pull`) | Customer | Params: `productId` | `200`: `{ success: true, message, data: { products: [] } }` |

---

### Module 8: Orders (`/api/orders` & `/api/admin/orders`)

#### Customer Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `POST` | `/api/orders/checkout` | Place COD/Zero-Total order or create/reuse pending Razorpay order inside a single-session transaction; aggregates duplicate `(product, variantId)` cart items, recalculates all prices/discounts/shipping/totals server-side, reserves stock, and removes ordered quantities from cart for COD/Zero-Total | Customer | Body: `{ shippingAddress, paymentMethod: "COD" \| "Razorpay", couponCode? }` | `201`: `{ success: true, message, data: { order } }` (`200` if reusing active pending Razorpay order) |
| `GET` | `/api/orders` | List authenticated customer's order history (`createdAt` desc) | Customer | Query: `page?, limit?, orderStatus?` | `200`: `{ success: true, message, data: { orders: [] }, meta }` |
| `GET` | `/api/orders/:orderNumber` | Get single order (must belong to `req.userId`) | Customer | Params: `orderNumber` | `200`: `{ success: true, message, data: { order } }` |
| `PATCH` | `/api/orders/:orderNumber/cancel` | Cancel own order (`Pending` / `Confirmed`). Restores stock & coupon reservation; triggers Razorpay refund if `paymentStatus === "Paid"` | Customer | Params: `orderNumber`; Body: `{ reason? }` | `200`: `{ success: true, message, data: { order } }` |

#### Admin Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/admin/orders` | List all orders with filters & pagination | Admin | Query: `page?, limit?, orderStatus?, paymentStatus?, paymentMethod?, search?` | `200`: `{ success: true, message, data: { orders: [] }, meta }` |
| `GET` | `/api/admin/orders/:orderId` | Get order by `_id` | Admin | Params: `orderId` | `200`: `{ success: true, message, data: { order } }` |
| `PATCH` | `/api/admin/orders/:orderId/status` | Update `orderStatus` / `paymentStatus` within strict allowlist: `Confirmed → Processing → Shipped → Delivered`; `Pending \| Confirmed \| Processing → Cancelled` (via shared `cancelOrderTransaction`); `Razorpay Pending → Confirmed` only if `paymentStatus === "Paid"`; `COD Pending → Paid` only when `orderStatus === "Delivered"` (**blocks manual `Razorpay` `Paid`/`Refunded` overrides** with `403`) | Admin | Params: `orderId`; Body: `{ orderStatus?, paymentStatus?, reason? }` | `200`: `{ success: true, message, data: { order } }` |

---

### Module 9: Payments (`/api/payments` & `/api/admin/orders/:orderId/refund/retry`)

| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `POST` | `/api/payments/razorpay/create-order` | **Concurrency-safe & idempotent:** Claims `NotCreated → Creating → Created` lock, returns existing `razorpayOrderId` or creates one using server `Order.totalAmount` (rejects expired/non-pending orders) | Customer | Body: `{ orderNumber }` | `200`: `{ success: true, message, data: { razorpayOrderId, amount, currency: "INR", keyId } }` (`409` if creation in progress) |
| `POST` | `/api/payments/razorpay/verify` | Verify `razorpayOrderId` matches DB order, verify HMAC-SHA256 signature (`timingSafeEqual`), fetch payment from Razorpay (`order_id`, `amount`, `currency`, `status`), mark `Paid`/`Confirmed` (or `202` if `authorized`), subtract ordered quantities from cart | Customer | Body: `{ orderNumber, razorpay_order_id, razorpay_payment_id, razorpay_signature }` | `200`: `{ success: true, message, data: { order } }` (`202` if `authorized`) |
| `POST` | `/api/payments/razorpay/webhook` | Fast-ack (`< 5s`) webhook receiver: verifies raw-body `X-Razorpay-Signature` & `x-razorpay-event-id`, durably persists `WebhookEvent` (`Received`), returns `200`, and processes asynchronously via background worker | Public (Razorpay Signature) | Raw JSON body + `X-Razorpay-Signature` + `x-razorpay-event-id` headers | `200`: `{ success: true, message, data: { received: true } }` |
| `POST` | `/api/admin/orders/:orderId/refund/retry` *(Proposed)* | Atomically claim `Failed → Initiated`, persist new `internalRefundId` + payload, and retry Razorpay refund (blocks concurrent retries with `409`) | Admin | Params: `orderId` | `200`: `{ success: true, message, data: { order } }` (`400`, `404`, `409`) |

---

### Module 10: Reviews (`/api/reviews` & `/api/admin/reviews`)

#### Customer / Public Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/products/:productId/reviews` | List approved reviews (`isApproved: true`) + dynamically aggregated `avgRating` and `totalReviews` (frontend obtains `product._id` from `GET /api/products/:slug`) | Public | Params: `productId`; Query: `page?, limit?` | `200`: `{ success: true, message, data: { reviews: [], avgRating, totalReviews }, meta }` |
| `POST` | `/api/reviews` | Create review (**only `Delivered` buyers** for `productId` are eligible; sets `isVerifiedPurchase: true`) | Customer | Body: `{ productId, rating, comment }` | `201`: `{ success: true, message, data: { review } }` (`403` if not delivered buyer) |
| `PUT` | `/api/reviews/:reviewId` | Update own review | Customer | Params: `reviewId`; Body: `{ rating?, comment? }` | `200`: `{ success: true, message, data: { review } }` |
| `DELETE` | `/api/reviews/:reviewId` | Delete own review | Customer | Params: `reviewId` | `200`: `{ success: true, message, data: null }` |

#### Admin Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/admin/reviews` | List all reviews | Admin | Query: `page?, limit?, isApproved?, productId?` | `200`: `{ success: true, message, data: { reviews: [] }, meta }` |
| `PATCH` | `/api/admin/reviews/:reviewId/approval` | Approve/hide review (`isApproved`) | Admin | Params: `reviewId`; Body: `{ isApproved }` | `200`: `{ success: true, message, data: { review } }` |
| `DELETE` | `/api/admin/reviews/:reviewId` | Delete any review | Admin | Params: `reviewId` | `200`: `{ success: true, message, data: null }` |

---

### Module 11: Coupons (`/api/coupons` & `/api/admin/coupons`)

#### Customer Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `POST` | `/api/coupons/validate` | Validate coupon (`isActive`, date window, `minimumOrderAmount`, global `usageLimit`, and per-user limit) against server-side cart subtotal | Customer | Body: `{ code }` | `200`: `{ success: true, message, data: { code, discountType, discountValue, discount, finalSubtotal } }` |

#### Admin Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/admin/coupons` | List all coupons | Admin | Query: `page?, limit?, isActive?` | `200`: `{ success: true, message, data: { coupons: [] }, meta }` |
| `POST` | `/api/admin/coupons` | Create coupon | Admin | Body: `{ code, discountType, discountValue, minimumOrderAmount?, maxDiscount?, usageLimit?, perUserLimit?, startDate, expiryDate, isActive? }` | `201`: `{ success: true, message, data: { coupon } }` |
| `PUT` | `/api/admin/coupons/:couponId` | Update coupon | Admin | Params: `couponId`; Body: coupon fields | `200`: `{ success: true, message, data: { coupon } }` |
| `DELETE` | `/api/admin/coupons/:couponId` | Delete or deactivate coupon | Admin | Params: `couponId` | `200`: `{ success: true, message, data: null }` |

---

### Module 12: Content, Contact, Newsletter & Settings *(Proposed Additions)*

#### Public Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/content` | Fetch active homepage banners, hero sections, & announcements | Public | — | `200`: `{ success: true, message, data: { content } }` |
| `GET` | `/api/settings` | Fetch public store settings (shipping charge, free-shipping threshold, COD enabled, support contact) | Public | — | `200`: `{ success: true, message, data: { settings } }` |
| `POST` | `/api/contact` | Submit customer contact inquiry | Public | Body: `{ name, email, subject, message }` | `201`: `{ success: true, message, data: null }` |
| `POST` | `/api/newsletter/subscribe` | Subscribe email; generates random token and stores only `SHA-256(token)` in `unsubscribeTokenHash` | Public | Body: `{ email }` | `201`: `{ success: true, message, data: null }` |
| `POST` | `/api/newsletter/unsubscribe` | Unsubscribe email by hashing incoming `token` (`SHA-256`) and matching `unsubscribeTokenHash` (never exposes stored hash) | Public | Body/Query: `{ token }` | `200`: `{ success: true, message, data: null }` |

#### Admin Endpoints
| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `PUT` | `/api/admin/content` | Update homepage banners, hero copy, & featured sections | Admin | Body: content fields | `200`: `{ success: true, message, data: { content } }` |
| `PUT` | `/api/admin/settings` | Update store shipping rules, COD toggle, & store info | Admin | Body: settings fields | `200`: `{ success: true, message, data: { settings } }` |
| `GET` | `/api/admin/contact` | List contact inquiries | Admin | Query: `page?, limit?, status?` | `200`: `{ success: true, message, data: { messages: [] }, meta }` |
| `PATCH` | `/api/admin/contact/:id` | Update inquiry status (`new`, `in_progress`, `resolved`) | Admin | Params: `id`; Body: `{ status }` | `200`: `{ success: true, message, data: { contactMessage } }` |
| `GET` | `/api/admin/newsletter` | List newsletter subscribers | Admin | Query: `page?, limit?, isSubscribed?` | `200`: `{ success: true, message, data: { subscribers: [] }, meta }` |

---

### Module 13: Admin Dashboard (`/api/admin/dashboard`)

| HTTP Method | Endpoint | Purpose | Authentication | Request Parameters | Expected Response |
|---|---|---|---|---|---|
| `GET` | `/api/admin/dashboard/stats` | Aggregated INR metrics: `grossCapturedRevenue` (sum of `Order.totalAmount` where `paymentStatus` in `["Paid", "Refunded"]` **+** sum of `PaymentAnomaly.capturedAmount` where `currency === "INR"`), `totalRefunded` (sum of `Order.paymentDetails.refundAmount` where `refundStatus === "Processed"` **+** sum of `PaymentAnomaly.capturedAmount` where `currency === "INR"` and `refundStatus === "Processed"`), **`netRevenue = grossCapturedRevenue - totalRefunded`**, **`nonInrAnomalies`** (grouped by `currency`: `{ currency, count, totalCaptured, totalRefunded }`), order counts by `orderStatus`, customer/product counts, low-stock variants, recent orders | Admin | Query: `lowStockThreshold?` (default `5`) | `200`: `{ success: true, message, data: { grossCapturedRevenue, totalRefunded, netRevenue, nonInrAnomalies: [], ordersByStatus, totalCustomers, totalProducts, lowStockVariants: [], recentOrders: [] } }` |

---

## 5. Critical Workflows & Concurrency Rules

### 5.1 MongoDB Transaction & Session Rules
- **Replica Set Requirement:** MongoDB multi-document transactions require a **Replica Set** (supported by MongoDB Atlas; standalone local `mongod` is not supported for transactions).
- **Single-Session Rule:** Every database read, write, and update inside a transaction (`Order`, `Product`, `Coupon`, `CouponUsage`, `Cart`, `Collection`) **must** pass `{ session }` to the Mongoose operation (`Model.findOne(...).session(session)`, `Model.findOneAndUpdate(..., { session })`, `Model.create([...], { session })`).
- **Counter Hot-Spot Avoidance:** `orderNumber` generation (`Counter`) **must run outside the checkout transaction** (gaps from aborted checkouts are allowed), or use a collision-safe random suffix—updating a single `Counter` document inside transactions creates a write hot-spot and `WriteConflict` errors under concurrent checkouts.
- **No Network I/O Inside Transactions:** External API calls (e.g., Razorpay `orders.create`, `orders.all`, `payments.fetch`, `payments.refund`) **must not** run inside an open MongoDB transaction so database locks are never held across network latency. Commit the DB transaction first (or claim an atomic `"Initiated"` / `"Creating"` lock), then call Razorpay.

### 5.2 Server-Side Checkout Calculation, Stock Reservation, Zero-Total & Selective Cart Clearing
During `POST /api/orders/checkout`, the server **never** trusts client-sent prices, discounts, shipping charges, or totals.
1. **One Active Pending Razorpay Order Per User, Snapshot Normalization & Replacement Race:**
   - The partial unique index on `Order` (`{ user: 1 }` with `partialFilterExpression: { paymentMethod: "Razorpay", orderStatus: "Pending", paymentStatus: "Pending" }`) includes **expired** pending orders (`paymentExpiresAt <= now`) until the background expiry job updates them.
   - **Canonical Snapshot Normalization & Serialization:** Before comparing an active pending order against the current checkout request and `Cart`, build a deterministic canonical JSON string with fixed property ordering:
     - **Items:** Aggregate duplicate `(product, variantId)` entries, map each to `{ product: String(product), variantId: String(variantId), quantity: Number(quantity) }`, and sort lexicographically by `${product}:${variantId}`.
     - **Coupon Code:** `typeof couponCode === "string" && couponCode.trim() !== "" ? couponCode.trim().toUpperCase() : null` (so `undefined`, `null`, `""`, and whitespace all canonicalize to `null`).
     - **Shipping Address:** Serialize with fixed key order `["fullName", "phone", "addressLine1", "addressLine2", "city", "state", "postalCode", "country"]`; for each field, `val == null ? "" : String(val).trim()`, with `addressLine2` normalizing missing/`null`/empty to `""` and `country` defaulting to `"India"` when missing/`null`/empty.
     - Comparing `JSON.stringify({ items, couponCode, shippingAddress })` guarantees property ordering, missing optional fields, `null` vs `""`, and whitespace never cause false mismatches.
   - **Pre-Checkout Lookup, Replacement Race & Bounded Retries (Max 3 Attempts, Always Fresh Reads):**
     Query `{ user: req.userId, paymentMethod: "Razorpay", orderStatus: "Pending", paymentStatus: "Pending" }`:
     - **If found and `paymentExpiresAt <= new Date()` (expired):** Synchronously run the idempotent expiry cancellation transaction (`Order.findOneAndUpdate({ _id: existing._id, orderStatus: "Pending", paymentStatus: "Pending" }, ...)` — restoring variant stock and releasing coupon reservation `"Reserved" → "Released"` **only if `findOneAndUpdate` returns non-null**) *before* proceeding with the new checkout.
     - **If found and `paymentExpiresAt > new Date()` (active — Proposed Behavior Requiring Approval in Section 6):** Compare canonical snapshots:
       - **Unchanged checkout snapshot:** Reuse and return the existing pending Razorpay order (`200`) without double-reserving stock.
       - **Changed checkout snapshot (cart, coupon, or address mismatch):** Atomically cancel the old pending order (`Order.findOneAndUpdate({ _id: existing._id, orderStatus: "Pending", paymentStatus: "Pending" }, { $set: { orderStatus: "Cancelled", paymentStatus: "Failed", cancelledAt: new Date(), cancellationReason: "Replaced by updated checkout" } }, { session, new: true })`):
         - **If non-null (this request won the replacement lock):** Restore `existing`'s stock and release its coupon reservation (`"Reserved" → "Released"`), then create a replacement pending order (preserving the partial unique index). Any late payment for the replaced Razorpay order follows the **Late Capture Policy** (Section 5.3.4).
         - **If `null` (concurrent worker modified `existing`):** Immediately abort the transaction without touching stock or coupons, then **fresh-read `existing` by `_id`** and query `{ user: req.userId, paymentMethod: "Razorpay", orderStatus: "Pending", paymentStatus: "Pending" }`:
           - If `existing` became `paymentStatus === "Paid"` or `orderStatus` in `["Confirmed", "Processing", "Shipped", "Delivered"]` → return `409 ORDER_ALREADY_PAID`.
           - If `existing` became `Cancelled` / `Failed` and **no** active pending order exists → proceed to create the replacement pending order in the next bounded retry attempt.
           - If **another active pending order** exists → compare its canonical snapshot (reuse if matching, or attempt replacement in the next bounded retry attempt).
           - *(Proposed reuse-if-unchanged / cancel-and-replace-if-changed policy vs. blocking new checkout is marked in Section 6 Business Decision #2 for approval.)*
   - **Simultaneous Checkout `E11000` Handling:** If two simultaneous `POST /api/orders/checkout` requests from the same user race on creating a new pending order and the second hits `E11000` on the partial unique index `{ user: 1 }`, abort the second transaction (rolling back its stock/coupon reservations), fresh-read `{ user: req.userId, paymentMethod: "Razorpay", orderStatus: "Pending", paymentStatus: "Pending" }`, and re-enter the bounded loop (max 3 attempts; return `409 CHECKOUT_CONFLICT_RETRY` if exhausted).
   - **Concurrency-Safe `Cart` Mutations, Validation, Versioning (`__v`) & Legacy Duplicate Cleanup (`Cart.user` Unique Index):**
     - `Cart.user` has an **existing** `unique: true` MongoDB index (`Backend/Models/cart.js`).
     - **Input & Catalog Validation (`POST` & `PATCH`):** Validate `Number.isInteger(quantity) && quantity >= 1` (`PATCH` with `quantity === 0` is **rejected** with `400 INVALID_QUANTITY`; customers must use `DELETE`). Load `Product` and verify `product.isActive === true` and `variantId` exists in `product.variants`.
     - **Universal `__v` Versioning Rule:** **Every** mutation that modifies `Cart.items` (`GET` legacy-duplicate normalization, `POST /api/cart/items`, `PATCH /api/cart/items/:productId/:variantId`, `DELETE /api/cart/items/:productId/:variantId`, `DELETE /api/cart`, and checkout selective cart clearing) **must** atomically include `$inc: { __v: 1 }`. Any operation that computes a new `items` array from a read snapshot (`GET` normalization, `PATCH` after merge) must guard its write with `{ _id: cart._id, __v: cart.__v }`, and on `null` (version conflict) **fresh-read `Cart` and retry** (bounded max 3 attempts; return `409 CART_CONFLICT_RETRY` if exhausted) so stale cleanup can never overwrite a concurrent `POST`, `PATCH`, or `DELETE`.
     1. Ensure the cart exists via `Cart.updateOne({ user }, { $setOnInsert: { user, items: [] } }, { upsert: true })`. If two simultaneous requests race on initial cart creation and the second hits `E11000` on `Cart.user`, **catch `11000` and continue** (the cart document now exists).
     2. **Legacy Duplicate Cleanup:** Whenever `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/:productId/:variantId`, or `checkout` detects duplicate `(product, variantId)` entries in `cart.items`, atomically merge them into single summed entries via `Cart.findOneAndUpdate({ _id: cart._id, __v: cart.__v }, { $set: { items: mergedItems }, $inc: { __v: 1 } }, { new: true })`, retrying with a fresh read on `null` (`__v` conflict). `DELETE /api/cart/items/:productId/:variantId` uses `$pull: { items: { product: productId, variantId } }` + `$inc: { __v: 1 }`.
     3. In `POST /api/cart/items`, atomically increment if present and within stock: `Cart.findOneAndUpdate({ user, items: { $elemMatch: { product: productId, variantId, quantity: { $lte: variant.stock - quantity } } } }, { $inc: { "items.$.quantity": quantity, __v: 1 } }, { new: true })`.
     4. If `null`, check if `(productId, variantId)` already exists in `Cart` (if so, combined quantity exceeds stock → `400 INSUFFICIENT_STOCK`). Otherwise, verify `quantity <= variant.stock` (`400 INSUFFICIENT_STOCK` if exceeded) and atomically `$push` **only if absent**: `Cart.findOneAndUpdate({ user, items: { $not: { $elemMatch: { product: productId, variantId } } } }, { $push: { items: { product: productId, variantId, quantity } }, $inc: { __v: 1 } }, { new: true })`.
     5. If Step 4 returns `null` (a concurrent request just `$push`ed it), retry Step 3 (within bounded retries).
2. **Generate `orderNumber` Outside Transaction:** Obtain `orderNumber` from `Counter` (or random suffix) before starting the checkout transaction. Validate `orderNumber` is unique and **`<= 40` characters** (Razorpay's `receipt` limit).
3. Inside the checkout session:
   1. Load `Cart` and **aggregate any duplicate `(product, variantId)` entries** by summing their quantities before stock validation.
   2. **Read `StoreSettings`:** If `paymentMethod === "COD"` and `!settings.codEnabled`, reject immediately with `400 COD_DISABLED`.
   3. **Conditional Stock Update Filter:** For each aggregated item, atomically decrement stock using the exact conditional filter:
      ```js
      Product.findOneAndUpdate(
        {
          _id: item.product,
          isActive: true,
          variants: { $elemMatch: { _id: item.variantId, stock: { $gte: item.quantity } } }
        },
        { $inc: { "variants.$.stock": -item.quantity } },
        { session, new: true }
      )
      ```
      If `null` is returned, abort the transaction with `400 INSUFFICIENT_STOCK`.
   4. Compute each item's `unitPrice` and `totalPrice` from `Product.variants[].price` (integer paise), and `subtotal` as their sum.
   5. If `couponCode` is provided, validate `Coupon` (`isActive`, date window, `minimumOrderAmount`, global `usageLimit`, and `CouponUsage` per-user limit) and compute `discount` (capped at `maxDiscount` and `subtotal`).
   6. Compute `shippingCharge` from `StoreSettings` (`0` if `subtotal - discount >= freeShippingThreshold` — *post-discount net merchandise value, subject to approval in Section 6* — else `defaultShippingCharge`).
   7. Compute `totalAmount = subtotal - discount + shippingCharge` (integer paise).
   8. **Immutable Order Item Snapshots:** Every created `Order.items[]` element persists immutable historical fields (`product`, `variantId`, `productName`, `image`, `size`, `sku`, `unitPrice`, `quantity`, `totalPrice`). Historical order endpoints (`GET /api/orders`, `GET /api/orders/:orderNumber`, `GET /api/admin/orders/*`) render purchased item details strictly from these stored snapshot fields and never depend on the current `Product` document.
   9. **Checkout Total Ranges (`totalAmount === 0`, `>= 100`, `1–99` Paise):** Razorpay requires a minimum payable amount of `100` paise (₹1.00):
      - `totalAmount === 0` (e.g., 100% coupon + free shipping): Skip Razorpay completely and mark the order `orderStatus: "Confirmed"`, `paymentStatus: "Paid"`, `paymentDetails: { provider: "ZeroTotal", status: "captured", paidAt: new Date() }`, and `couponReservationStatus: "Used"` inside the checkout transaction.
      - `0 < totalAmount < 100` with `paymentMethod === "Razorpay"`: **Reject** with `400 AMOUNT_BELOW_GATEWAY_MINIMUM` ("Razorpay requires at least ₹1.00 / 100 paise")—never send `< 100` paise to Razorpay.
      - `totalAmount >= 100` with `paymentMethod === "Razorpay"`: Proceed with pending Razorpay order creation.
4. **Quantity-Preserving Selective Cart Clearing (Duplicate-Safe & Version-Guarded):**
   - Executed inside the checkout transaction for **COD** and **Zero-Total** orders, and after payment capture for **Razorpay** orders (`totalAmount > 0`).
   - Every selective-clear mutation **must be `__v`-guarded** (`{ _id: cart._id, __v: cart.__v }`) and increment `__v` (`$inc: { __v: 1 }`), matching the universal cart concurrency strategy. On a version conflict (`null` return), fresh-read `Cart` and retry up to **3 attempts** (or abort/retry the enclosing transaction on `WriteConflict`).
   - Never wipe the entire cart or delete an entire `(product, variantId)` entry if the customer added extra units *after* checkout began, and never remove more than `orderedQty`. Even if legacy duplicate `(product, variantId)` entries exist in `Cart.items`, deduct across matching entries up to `remainingQty` (`deduct = Math.min(entry.quantity, remainingQty)`), updating/removing entries in a `__v`-guarded write (`{ _id: cart._id, __v: cart.__v }`, `$set: { items: updatedItems }, $inc: { __v: 1 }`, passing `{ session }` when inside a transaction).
   - This preserves any extra units added concurrently while preventing negative quantities or lost concurrent cart updates.

### 5.3 Razorpay Order Creation Concurrency, Payment Retries & Expiry Race Policy
1. **At Checkout (`Razorpay`, `totalAmount > 0`):** Inside a single-session transaction, reserve `Product.variants.$.stock`, reserve `Coupon.usedCount` + `CouponUsage`, and create `Order` with `paymentStatus: "Pending"`, `orderStatus: "Pending"`, `paymentDetails.orderCreationStatus: "NotCreated"`, `paymentDetails.status: "created"`, and `paymentExpiresAt = now + 15 minutes` *(proposed field)*.
2. **Concurrency-Safe & Fenced `create-order` (`NotCreated → Creating → Created`):**
   - `POST /api/payments/razorpay/create-order` verifies `order.user.equals(req.userId)`, `order.orderStatus === "Pending"`, `order.paymentStatus === "Pending"`, and `order.paymentExpiresAt > new Date()`.
   - If `order.paymentDetails.orderCreationStatus === "Created"` and `order.paymentDetails.razorpayOrderId` exists, return it immediately.
   - **Atomic Lock Claim with `creationAttemptId` Fencing:** Generate `const creationAttemptId = crypto.randomUUID()` and claim the lock:
     ```js
     Order.findOneAndUpdate(
       {
         _id: order._id,
         orderStatus: "Pending",
         paymentStatus: "Pending",
         $expr: { $gt: ["$paymentExpiresAt", "$$NOW"] },
         $or: [
           { "paymentDetails.orderCreationStatus": "NotCreated" },
           { "paymentDetails.orderCreationStatus": "Creating", "paymentDetails.orderCreationStartedAt": { $lte: staleThreshold } }
         ]
       },
       {
         $set: {
           "paymentDetails.orderCreationStatus": "Creating",
           "paymentDetails.creationAttemptId": creationAttemptId,
           "paymentDetails.orderCreationStartedAt": new Date()
         }
       },
       { new: true }
     )
     ```
   - If `null` is returned, another request is actively creating the order (re-read once; if still `"Creating"`, return `409 PAYMENT_ORDER_CREATION_IN_PROGRESS`).
   - **Crash Recovery, Duplicate Receipt & Fenced Persistence:** Validate `order.orderNumber.length <= 40`. When reclaiming a stale `"Creating"` lock (`now - orderCreationStartedAt > 30s`), or if `razorpay.orders.create(...)` fails with a duplicate-receipt error, **query Razorpay** (`razorpay.orders.all({ receipt: order.orderNumber })`) and validate `existingGwOrder.receipt === order.orderNumber`, `existingGwOrder.amount === order.totalAmount`, and `existingGwOrder.currency === "INR"`. If none exists, call `razorpay.orders.create({ amount: order.totalAmount, currency: "INR", receipt: order.orderNumber })`.
   - **Fenced Save:** Persist `razorpayOrderId` **only if `creationAttemptId` still matches**:
     ```js
     Order.findOneAndUpdate(
       { _id: order._id, "paymentDetails.orderCreationStatus": "Creating", "paymentDetails.creationAttemptId": creationAttemptId },
       { $set: { "paymentDetails.orderCreationStatus": "Created", "paymentDetails.razorpayOrderId": gwOrder.id } },
       { new: true }
     )
     ```
     If `null` is returned (a newer worker reclaimed the stale lock and overwrote `creationAttemptId`), discard this worker's result and re-read `Order` to return the winning `razorpayOrderId`.
   - **Shared Matching With Section 5.6:** If an order's `razorpayOrderId` was not persisted before a crash and a payment arrives via `/verify` or `/webhook`, the shared matcher looks up `Order` by `payment.order_id` first, then falls back to `razorpay.orders.fetch(payment.order_id)` and validates **all 5 invariants** (`gwOrder.receipt === order.orderNumber`, `gwOrder.amount === order.totalAmount`, `gwOrder.currency === "INR"`, `order.paymentMethod === "Razorpay"`, and `orderCreationStatus` in `["NotCreated", "Creating"]` with empty `razorpayOrderId`) before healing `razorpayOrderId`—never attaching a gateway order to an unrelated internal order.
3. **Failed Payment Attempt (`payment.failed` Within Window):**
   - If a payment attempt fails while `orderStatus === "Pending"` and `new Date() < order.paymentExpiresAt`, **do NOT cancel the internal order or release stock or coupon reservations**. Update `paymentDetails.status: "attempt_failed"` and allow the customer to retry payment on the same `razorpayOrderId` within `paymentExpiresAt`.
4. **Expiry & Webhook Race (Explicit Business Policy):**
   - **Exact Deadline Semantics (Database Server Time `$$NOW`):** Expiry is evaluated at the exact moment of the atomic MongoDB conditional write using MongoDB's cluster server timestamp `$$NOW` (`$expr: { $gt: ["$paymentExpiresAt", "$$NOW"] }` for normal confirmation, and `$expr: { $lte: ["$paymentExpiresAt", "$$NOW"] }` for expiry cancellation / late capture). Using `$$NOW` avoids clock skew across backend instances and guarantees normal confirmation and expiry cancellation are strictly mutually exclusive and **cannot both win**.
   - **Expiry Job** (runs every 2 minutes): Queries `{ paymentMethod: "Razorpay", paymentStatus: "Pending", orderStatus: "Pending", $expr: { $lte: ["$paymentExpiresAt", "$$NOW"] } }`. Inside a single-session transaction, it atomically updates `{ _id, orderStatus: "Pending", paymentStatus: "Pending", $expr: { $lte: ["$paymentExpiresAt", "$$NOW"] } }` → `{ orderStatus: "Cancelled", paymentStatus: "Failed", cancelledAt: new Date(), cancellationReason: "Payment expired" }`. Stock and coupon reservation (`"Reserved" → "Released"`) are restored **only if** this atomic update returns the document.
   - **Late Capture Policy (Capture Processed After `paymentExpiresAt` — Requires Approval in Section 6):**
     - **Selected Policy (Auto-Refund Late Captures):** Normal payment confirmation **requires `$expr: { $gt: ["$paymentExpiresAt", "$$NOW"] }`**. Once `$$NOW >= paymentExpiresAt` (whether or not the background expiry job has run yet), the internal order is **never** confirmed and its stock is **never** kept reserved:
       - **Case A (Expiry job already cancelled the order: `orderStatus: "Cancelled"`, `paymentStatus: "Failed"`):** Inside a single-session transaction, atomically transition `{ _id, orderStatus: "Cancelled", paymentStatus: "Failed" }` → `$set: { paymentStatus: "Paid", "paymentDetails.provider": "Razorpay", "paymentDetails.razorpayPaymentId": razorpayPaymentId, "paymentDetails.razorpayOrderId": razorpayOrderId, "paymentDetails.status": "captured_late", "paymentDetails.paidAt": new Date(), "paymentDetails.refundStatus": "Pending", "paymentDetails.refundAmount": order.totalAmount }`, keeping `orderStatus: "Cancelled"` and **never** restoring stock/coupons twice.
       - **Case B (Expiry job has NOT run yet: `orderStatus: "Pending"`, `paymentStatus: "Pending"`, `$expr: { $lte: ["$paymentExpiresAt", "$$NOW"] }`):** Inside a single-session transaction, atomically transition `{ _id, orderStatus: "Pending", paymentStatus: "Pending", $expr: { $lte: ["$paymentExpiresAt", "$$NOW"] } }` → `$set: { orderStatus: "Cancelled", cancelledAt: new Date(), cancellationReason: "Payment expired (late capture)", paymentStatus: "Paid", "paymentDetails.provider": "Razorpay", "paymentDetails.razorpayPaymentId": razorpayPaymentId, "paymentDetails.razorpayOrderId": razorpayOrderId, "paymentDetails.status": "captured_late", "paymentDetails.paidAt": new Date(), "paymentDetails.refundStatus": "Pending", "paymentDetails.refundAmount": order.totalAmount }`, and **only if this update returns non-null**, restore variant stock and release coupon reservation (`"Reserved" → "Released"`) once in the same transaction.
     - **Consequence:** In both cases, `orderStatus` is `"Cancelled"`, `paymentStatus` is `"Paid"`, `refundStatus` is `"Pending"`, stock/coupons are restored **exactly once**, and the late capture enters the **exact same durable refund workflow** (Section 5.7). On `/verify`, return `409 Conflict` (`ORDER_EXPIRED_REFUND_INITIATED`).

### 5.4 Concurrency-Safe Coupon Reservation Lifecycle
- **Association with Order:** Each coupon usage is tied to an `Order` via `Order.couponCode` and `Order.couponReservationStatus` (`"None" | "Reserved" | "Used" | "Released"`, *proposed field*).
- **Reservation at Checkout (`POST /api/orders/checkout`):**
  1. **Global Limit & Atomic Eligibility Filter:** Atomically validate and increment `Coupon.usedCount` inside the checkout transaction in a single query:
     ```js
     Coupon.findOneAndUpdate(
       {
         code: normalizedCode,
         isActive: true,
         startDate: { $lte: now },
         expiryDate: { $gt: now },
         minimumOrderAmount: { $lte: subtotal },
         $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }]
       },
       { $inc: { usedCount: 1 } },
       { session, new: true }
     )
     ```
     If `null` is returned, abort the transaction with `400 COUPON_INVALID_OR_LIMIT_REACHED`.
  2. **Simultaneous Per-User Limit Safety (`perUserLimit`):**
     - If `coupon.perUserLimit == null` (loose equality covers both `null` and `undefined` for older `Coupon` documents predating this field), skip per-user tracking (unlimited per user; only global `usageLimit` applies).
     - If `coupon.perUserLimit != null`, use a proposed **`CouponUsage`** collection with unique index `{ coupon: 1, user: 1 }` inside the same transaction:
       1. First attempt `CouponUsage.findOneAndUpdate({ coupon, user, count: { $lt: coupon.perUserLimit } }, { $inc: { count: 1 } }, { session, new: true })`.
       2. If `null` is returned, check if a `CouponUsage` record exists for `(coupon, user)`: if it exists (`count >= perUserLimit`), abort transaction and return `409 COUPON_LIMIT_REACHED`.
       3. If none exists, attempt `CouponUsage.create([{ coupon, user, count: 1 }], { session })`.
       4. **MongoDB Transaction Rule on `E11000`:** Once `E11000` occurs inside a MongoDB transaction, **the entire transaction is aborted by MongoDB—do NOT continue executing operations on that session**. Immediately `abortTransaction()` and `endSession()`. If `perUserLimit === 1`, return `409 COUPON_LIMIT_REACHED`. If `perUserLimit > 1`, retry the **complete checkout transaction from scratch** (new session, preserving atomic stock + coupon updates) within the bounded retry limit.
  3. **Transaction Retries & Limit Changes:**
     - Transient MongoDB `TransientTransactionError` / `WriteConflict` errors (e.g., concurrent stock/coupon writes) retry the full transaction with bounded backoff (max 3 attempts); business rejections (`409 COUPON_LIMIT_REACHED`, `400 INSUFFICIENT_STOCK`) are never retried.
     - If an Admin lowers `usageLimit` / `perUserLimit` or deactivates a coupon *after* a Razorpay order already holds a `"Reserved"` reservation, existing reservations remain honored for that order; releasing a reservation later always decrements only if `usedCount > 0` / `count > 0`.
  4. **Initial State:** Set `Order.couponReservationStatus` to `"Used"` for **COD** / **Zero-Total** orders (immediately confirmed) and `"Reserved"` for **Razorpay** orders (`totalAmount > 0`).
- **Confirmation (`Reserved` → `Used`):** When Razorpay payment succeeds (`verify` or `payment.captured`), atomically set `couponReservationStatus: "Used"`.
- **Safe Release (`Reserved` / `Used` → `Released`) — Single-Restoration Invariant:** Release reservations **only** on terminal cancellation, expiry, or final failure—**never** on retryable `payment.failed` events. Both stock (`Product.variants.$.stock`) and coupon reservations (`Coupon.usedCount` + `CouponUsage.count`) may **only** be restored inside the same transaction **after** a conditional `Order.findOneAndUpdate` transitions `orderStatus` from `{ $in: ["Pending", "Confirmed", "Processing"] }` to `"Cancelled"` and returns a non-null document (guarded further by `{ couponCode: { $ne: null }, couponReservationStatus: { $in: ["Reserved", "Used"] } }` → `"Released"`). If `findOneAndUpdate` returns `null`, abort immediately without restoring stock or coupons so simultaneous cancellation, expiry, and payment-processing operations can never restore twice.

### 5.5 Explicit Order & Payment Transitions (COD vs. Razorpay)

**COD Order Lifecycle (Not Paid at Checkout):**
- **Checkout:** `orderStatus: "Confirmed"`, `paymentStatus: "Pending"` (never `"Paid"` at checkout).
- **Fulfillment:** `Confirmed` → `Processing` → `Shipped` → `Delivered`. Upon cash collection after `orderStatus === "Delivered"`, Admin updates `paymentStatus: "Pending" → "Paid"`.
- **Cancellation (before delivery):** `orderStatus: "Cancelled"`, `paymentStatus: "Pending" → "Failed"` (releases stock & coupon; no payment gateway refund needed).

**Razorpay Order Lifecycle:**
- **Checkout (`totalAmount > 0`):** `orderStatus: "Pending"`, `paymentStatus: "Pending"`.
- **Retryable Payment Failure (`payment.failed` within window):** `orderStatus` remains `"Pending"`, `paymentStatus` remains `"Pending"`, `paymentDetails.status: "attempt_failed"` (stock & coupon remain `"Reserved"`).
- **Payment Captured / Verified:** `orderStatus: "Pending" → "Confirmed"`, `paymentStatus: "Pending" → "Paid"`, `couponReservationStatus: "Reserved" → "Used"`.
- **Customer Cancels Pending Order:** `orderStatus: "Pending" → "Cancelled"`, `paymentStatus: "Pending" → "Failed"`, atomically restores variant stock and releases coupon reservation (`"Reserved" → "Released"`). Any later payment capture on that Razorpay order follows the **Late Capture Policy** (Section 5.3).
- **Expired Before Capture:** `orderStatus: "Pending" → "Cancelled"`, `paymentStatus: "Pending" → "Failed"` (restores stock & releases coupon).
- **Fulfillment:** `Confirmed` → `Processing` → `Shipped` → `Delivered`.
- **Cancellation After Payment (`Paid`):** `orderStatus` → `"Cancelled"`, sets `refundStatus: "Pending"` in the same transaction, and `paymentStatus: "Paid" → "Refunded"` only after `paymentDetails.refundStatus === "Processed"`.

**Allowed `orderStatus` Transitions & Inventory Restoration Rules:**
- `Pending` → `Confirmed` *(for `Razorpay`, allowed **only** if `paymentStatus === "Paid"`)* | `Cancelled` *(restores stock & coupon)*
- `Confirmed` → `Processing` | `Cancelled` *(restores stock & coupon)*
- `Processing` → `Shipped` | `Cancelled` *(Admin only; restores stock & coupon because items have not been physically dispatched)*
- `Shipped` → `Delivered` *(cancellation **not** allowed; physically dispatched items never auto-restore to sellable inventory—returns/restocking require a separate post-delivery inspection workflow)*
- `Delivered` → *(terminal for order lifecycle; returns/restocking out of scope for cancellation)*
- `Cancelled` → *(terminal)*

**Allowed `paymentStatus` Transitions & Admin Allowlist:**
- `Pending` → `Paid` *(via `processRazorpayPaymentSuccess` / Zero-Total checkout, OR Admin **only** when `paymentMethod === "COD"` AND `orderStatus === "Delivered"`)* | `Failed`
- `Paid` → `Refunded` *(only after `paymentDetails.refundStatus === "Processed"` via Section 5.7—never manually by Admin)*
- `Failed` → `Paid` *(allowed **only** for verified late capture on a `Cancelled` Razorpay order, which immediately sets `refundStatus: "Pending"` and enters Section 5.7)* | *(otherwise terminal)*
- `Refunded` → *(terminal)*
- **Admin Allowlist & Restrictions:** In `PATCH /api/admin/orders/:orderId/status`, Admins may only advance `orderStatus` (`Confirmed → Processing → Shipped → Delivered`), cancel (`Pending | Confirmed | Processing → Cancelled` via shared `cancelOrderTransaction`), or set `COD` `paymentStatus: "Pending → Paid"` after `Delivered`. Any manual `paymentStatus` change on `Razorpay` orders or manual `"Refunded"` override is rejected with `403 FORBIDDEN_PAYMENT_OVERRIDE`.

### 5.6 Shared Payment Processing, Normalized Validation & Webhook Idempotency
Both `POST /api/payments/razorpay/verify` and `POST /api/payments/razorpay/webhook` **must delegate to the same shared validation and payment-processing service** (`validateAndMatchCapturedPayment` + `processRazorpayPaymentSuccess`) so order matching, mismatch checks, selective cart clearing, duplicate capture handling, and late-capture refunds are identical and idempotent.

1. **Shared `validateAndMatchCapturedPayment` & `/api/payments/razorpay/verify`:**
   - On `/verify`, reject if `!order.user.equals(req.userId)` (note: `order.user` and `req.userId` are `ObjectId` instances, so `.equals()` or `String()` comparison is required instead of `!==`) or if `order.paymentDetails.razorpayOrderId` exists and `!== razorpay_order_id`. Verify HMAC-SHA256 signature (`crypto.timingSafeEqual`).
   - Fetch payment from Razorpay (`razorpay.payments.fetch(razorpay_payment_id)`):
     - **Capture Policy (`authorized` vs. `captured`):**
       - **Recommended (Dashboard Auto-Capture):** Configure **Auto-capture all payments** globally in the **Razorpay Dashboard** (*Account & Settings → Capture and refund settings → Payment Capture*). (Optionally, `payment_capture: 1` may be passed on `razorpay.orders.create` if verified on the installed `razorpay` Node SDK version.) If `payment.status === "authorized"` in `/verify`, return `202` (`PAYMENT_PROCESSING`) and rely on the `payment.captured` webhook to confirm the order.
       - **Alternative (Manual Capture Enabled):** If automatic capture is disabled, `/verify` (or `payment.authorized` worker) must explicitly call `razorpay.payments.capture(razorpay_payment_id, order.totalAmount, "INR")` **after** validating `order_id`, `amount`, `currency`, and `$expr: { $gt: ["$paymentExpiresAt", "$$NOW"] }`, and only confirm once `status === "captured"`.
       - **Invariant:** Never confirm or fulfill an order while `payment.status === "authorized"`.
     - Require `payment.status === "captured"`.
   - **Shared Order Matching & Crash-Heal (`payment.order_id` + `receipt`):**
     1. Look up `Order` by `"paymentDetails.razorpayOrderId": payment.order_id`.
     2. If not found, fetch `gwOrder = await razorpay.orders.fetch(payment.order_id)` and look up `Order` by `{ orderNumber: gwOrder.receipt, paymentMethod: "Razorpay" }`.
        - If found, validate **all 5 invariants** before healing: `gwOrder.receipt === order.orderNumber`, `gwOrder.amount === order.totalAmount`, `gwOrder.currency === "INR"`, `order.paymentMethod === "Razorpay"`, and `order.paymentDetails.orderCreationStatus` in `["NotCreated", "Creating"]` with empty `razorpayOrderId`. Only when all 5 pass, **heal `paymentDetails.razorpayOrderId = payment.order_id` and `paymentDetails.orderCreationStatus = "Created"`**—never attach a gateway order to an unrelated or already-linked internal order.
        - On `/verify`, if `payment.order_id` does not match the caller's order (nor passes the 5-invariant `receipt` heal), reject with `400 PAYMENT_ORDER_MISMATCH` **without** triggering any refund (a client cannot trigger refunds of unrelated payments).
        - On `/webhook`, if **neither** `razorpayOrderId` nor a valid `receipt` heal matches any internal `Order`, atomically upsert **`PaymentAnomaly`** (`UNMATCHED_ORDER`, keyed by unique `razorpayPaymentId`) and refund `payment.amount` via Section 5.7.5.
   - **Normalized Amount & Currency Validation:**
     - If `payment.amount !== order.totalAmount` or `payment.currency !== "INR"`, atomically upsert **`PaymentAnomaly`** (`AMOUNT_OR_CURRENCY_MISMATCH`, keyed by unique `razorpayPaymentId`, recording `expectedAmount: order.totalAmount`, `capturedAmount: payment.amount`, `currency: payment.currency`, `reason`) and trigger the **Anomaly Refund Workflow** (Section 5.7.5) for `payment.amount`, returning `400 PAYMENT_MISMATCH_REFUND_INITIATED` on `/verify`.
   - **Idempotency & Duplicate Capture Handling:**
     - If `order.paymentStatus` is in `["Paid", "Refunded"]` and `order.paymentDetails.razorpayPaymentId === razorpay_payment_id`: return `200` as a safe no-op without overwriting `razorpayPaymentId`, repeating cart clearing, or creating any anomaly/second refund.
     - **Two Different Captured Payment IDs for the Same Order:** If `order.paymentStatus` is in `["Paid", "Refunded"]` and `order.paymentDetails.razorpayPaymentId` exists and `!== razorpay_payment_id`: **never overwrite the original `razorpayPaymentId`**. Atomically upsert `PaymentAnomaly` (`DUPLICATE_CAPTURE`, keyed by unique `razorpayPaymentId`, `capturedAmount: payment.amount`, `orderId: order._id`) and initiate a full refund of the duplicate `razorpay_payment_id` via Section 5.7.5.
     - Otherwise, inside a single-session transaction, attempt normal confirmation with **`$expr: { $gt: ["$paymentExpiresAt", "$$NOW"] }`**: atomically update `{ _id: order._id, orderStatus: "Pending", paymentStatus: "Pending", $expr: { $gt: ["$paymentExpiresAt", "$$NOW"] } }` → `$set: { paymentStatus: "Paid", orderStatus: "Confirmed", couponReservationStatus: "Used", "paymentDetails.provider": "Razorpay", "paymentDetails.razorpayOrderId": payment.order_id, "paymentDetails.razorpayPaymentId": razorpay_payment_id, "paymentDetails.status": "captured", "paymentDetails.paidAt": new Date() }` and selectively decrement/remove ordered items from `Cart`.
     - **If normal confirmation returns `null`:** Abort the transaction and **fresh-read `Order`** by `_id` (outside the stale snapshot):
       1. If `order.paymentStatus` is in `["Paid", "Refunded"]`:
          - Same `razorpayPaymentId === razorpay_payment_id` → safe `200` no-op.
          - Different `razorpayPaymentId !== razorpay_payment_id` → **never overwrite the original `razorpayPaymentId`**; atomically upsert `PaymentAnomaly` (`DUPLICATE_CAPTURE`, keyed by unique `razorpayPaymentId`) and refund the second captured payment via Section 5.7.5.
       2. If `order.orderStatus === "Cancelled"` or `order.paymentExpiresAt <= now` → apply the **Late Capture Policy** (Section 5.3.4, Case A or Case B).
2. **`/api/payments/razorpay/webhook` (Fast-Ack `< 5s` Receiver & Durable Poller):**
   - Apply `express.raw({ type: "application/json" })` **only on the `/api/payments/razorpay/webhook` route**, registered before the global `express.json()` middleware in `server.js`, and verify `X-Razorpay-Signature`.
   - **Supported Event-Type Allowlist:** `["payment.captured", "payment.failed", "payment.authorized", "refund.processed", "refund.failed"]`. Valid signed Razorpay events outside this allowlist are still durably recorded in `WebhookEvent` with `status: "Processed"`, `processedAt: new Date()`, `expiresAt` (never queued for retries) and acknowledged with `200 OK` as a safe no-op.
   - **Phase 1 — Fast Durable Ingestion (HTTP Request, `< 5s`):**
     1. After `X-Razorpay-Signature` verification, extract `const eventId = req.headers["x-razorpay-event-id"]`. Validate that `eventId` is a non-empty string (`400 MISSING_WEBHOOK_EVENT_ID` if missing/empty). Razorpay assigns a distinct `x-razorpay-event-id` per event delivery, ensuring different event types for the same payment are never treated as duplicates.
     2. If `eventType` is not in the supported allowlist, persist `WebhookEvent` (`status: "Processed"`, `processedAt: new Date()`, `expiresAt: now + 30 days`) with minimal metadata (`{ eventType }`) and return `200 OK` immediately.
     3. Extract `normalizedPayload` using an **explicit strict allowlist** (`{ eventType, razorpayOrderId, razorpayPaymentId, refundId, amount, currency, status, receipt, internalRefundId: notes?.internalRefundId || null, orderNumber: notes?.orderNumber || null }`)—**never store arbitrary `notes`**, `card`, `vpa`, `bank`, `email`, or `contact` fields.
     4. Durably persist `WebhookEvent.create({ eventId, eventType, normalizedPayload, status: "Received", attempts: 0, nextAttemptAt: new Date() })` (if `E11000`, the event is already durably stored—return `200` immediately). If persistence fails (non-`11000`), return `500` **without acknowledging** so Razorpay retries.
     5. **Only after** durable storage succeeds, return `200 OK` (`{ success: true, message, data: { received: true } }`) well within Razorpay's 5-second timeout, and optionally nudge the background worker (`setImmediate` as a fast-path hint only—never as the sole execution mechanism).
   - **Phase 2 — Durable Startup + Periodic Poller, Lease Fencing & Exhausted Handling (`Received` → `Processing` → `Processed` | `Failed` | `Exhausted`):**
     - `maxAttempts: 5` means **5 total attempts** (1 initial attempt + 4 retries with backoff `["30s", "2m", "10m", "30m"]`).
     1. **Stale Exhausted Sweep:** Before claiming work, transition any stale `Processing` event that has already reached `maxAttempts` directly to `"Exhausted"`: `updateMany` `{ status: "Processing", processingStartedAt: { $lte: staleThreshold }, attempts: { $gte: maxAttempts } }` → `$set: { status: "Exhausted", exhaustedAt: new Date(), lastError: "Worker lease expired at maxAttempts" }, $unset: { processingAttemptId: 1 }` and emit an operational alert.
     2. **Startup & Periodic Poller (e.g., every 10–15 seconds) with Lease Token:** Generate `const processingAttemptId = crypto.randomUUID()` and atomically claim `{ $or: [{ status: "Received", nextAttemptAt: { $lte: now } }, { status: "Failed", nextAttemptAt: { $lte: now } }, { status: "Processing", processingStartedAt: { $lte: staleThreshold } }], attempts: { $lt: maxAttempts } }` → `$set: { status: "Processing", processingAttemptId, processingStartedAt: new Date() }, $inc: { attempts: 1 }`.
     3. Execute the idempotent payment/refund processor using `normalizedPayload`.
     4. **Lease-Fenced Completion:** Update **only** if `{ _id: event._id, status: "Processing", processingAttemptId }` matches → `$set: { status: "Processed", processedAt: new Date(), expiresAt: now + 30 days }, $unset: { processingAttemptId: 1 }`. If `null` is returned, the lease was lost/reclaimed; abort without overwriting.
     5. **Lease-Fenced Failure:** Update **only** if `{ _id: event._id, status: "Processing", processingAttemptId }` matches:
        - If `claimedEvent.attempts < maxAttempts` (attempts 1–4): set `status: "Failed"`, `lastError`, `$unset: { processingAttemptId: 1 }`, and schedule `nextAttemptAt` using backoff index `claimedEvent.attempts - 1` (`30s`, `2m`, `10m`, `30m`).
        - If `claimedEvent.attempts >= maxAttempts` (5th attempt failed): transition `status: "Exhausted"`, `exhaustedAt: new Date()`, `lastError`, `$unset: { processingAttemptId: 1 }`, log a structured operational alert (`eventId`, `eventType`, `orderId`, `lastError` — no PII), and halt automatic retries until manual recovery (re-queueing `"Exhausted"` → `"Received"`, `attempts: 0`, `nextAttemptAt: new Date()`).
   - **Out-of-Order & Refund Webhook Rules:**
     - **Payment Failure vs. Capture Race (`payment.failed`):** Always process `payment.failed` with an **atomic conditional update** (never overwrite a captured payment):
       ```js
       Order.findOneAndUpdate(
         {
           _id: order._id,
           orderStatus: "Pending",
           paymentStatus: "Pending",
           $expr: { $gt: ["$paymentExpiresAt", "$$NOW"] }
         },
         { $set: { "paymentDetails.status": "attempt_failed" } },
         { new: true }
       )
       ```
       - **If `null` is returned:** Re-read `Order` by `_id`. If `paymentStatus === "Paid"` or `orderStatus !== "Pending"`, ignore the delayed failure event (`200` no-op, preserving `paymentDetails.status: "captured"`). If `paymentExpiresAt <= new Date()`, do not set `attempt_failed`; leave it for the expiry job (`Cancelled` + `Failed`).
       - Otherwise, stock and coupon reservations remain `"Reserved"` for retry within `paymentExpiresAt`.
     - If `payment.captured` arrives when `orderStatus === "Cancelled"` or `paymentExpiresAt <= now`, apply the Late Capture Policy (Section 5.3.4, Case A or Case B).
     - For `refund.processed` / `refund.failed` **(Including Early Webhooks Before `refundId` Is Persisted):**
       - Compute one normalized refund identifier: `const webhookRefundId = refund.notes?.internalRefundId || refund.receipt`. If `!webhookRefundId`, reject/log as malformed (`400 MISSING_REFUND_REFERENCE`) without mutating any order.
       - Match `Order` (or `PaymentAnomaly`) using **`razorpayPaymentId === refund.payment_id`** AND **`internalRefundId === webhookRefundId`**, plus **`refund.amount === order.totalAmount`** (or `anomaly.capturedAmount`) AND **`refund.currency === "INR"`** (or `anomaly.currency`).
       - **Reject stale events from previous refund attempts:** If `webhookRefundId !== paymentDetails.internalRefundId` (e.g., a webhook from an older failed attempt arriving after Admin retry generated a new `internalRefundId`), ignore as stale (`200` no-op).
       - If `paymentDetails.refundId` is already set and `!== refund.id`, ignore/log as mismatch. If `paymentDetails.refundId` is missing (early webhook arriving before the refund HTTP response was persisted), safely populate `paymentDetails.refundId = refund.id` atomically alongside `"Processed"` (and `Order.paymentStatus = "Refunded"`) or `"Failed"`, guarded by `{ _id, "paymentDetails.internalRefundId": webhookRefundId, "paymentDetails.refundStatus": { $ne: "Processed" } }` so `"Processed"` is never overwritten.

### 5.7 Crash-Safe & Duplicate-Safe Refund Workflow (Order & Anomaly Refunds)
- **Refund Policy (Full Refunds Only):** Cancelled paid orders support **full refunds only** (`refundAmount === order.totalAmount`). Anomaly refunds refund `capturedAmount`. *(Partial refunds are not supported unless approved in Section 6.)*
- **Verified Razorpay Node SDK & Header Support:** `razorpay.payments.fetch(paymentId)`, `razorpay.payments.fetchMultipleRefund(paymentId)`, `razorpay.payments.refund(paymentId, { amount, receipt, notes })`, and Razorpay's documented **`X-Refund-Idempotency`** HTTP header (value >= 10 chars, alphanumeric/`-`/`_`, e.g., UUID v4; requires identical request body on retries; returns `409 Conflict` while an earlier request is still processing). *(Implementation note: verify whether the installed `razorpay` Node SDK version supports passing custom `X-Refund-Idempotency` headers; if not, send the refund request via a direct HTTPS/`fetch` call to `https://api.razorpay.com/v1/payments/:paymentId/refund`.)*

1. **Shared Cancellation & Payment Race Protection (Customer & Admin — Single-Restoration Invariant):**
   - Both `PATCH /api/orders/:orderNumber/cancel` and Admin `PATCH /api/admin/orders/:orderId/status` (`Cancelled`) invoke `cancelOrderTransaction`.
   - **Preventing Cancellation vs. Payment Race:** Never determine refund requirements from a stale pre-transaction read. Inside the single-session transaction:
     1. Read the current order **inside the session**: `currentOrder = await Order.findById(orderId).session(session)`.
     2. Pin **both** `orderStatus` and `paymentStatus` in the conditional update filter:
        ```js
        const isPaid = currentOrder.paymentStatus === "Paid";
        const updatedOrder = await Order.findOneAndUpdate(
          {
            _id: orderId,
            orderStatus: { $in: allowedStatuses },
            paymentStatus: currentOrder.paymentStatus
          },
          {
            $set: {
              orderStatus: "Cancelled",
              cancelledAt: new Date(),
              cancellationReason,
              ...(isPaid
                ? { "paymentDetails.refundStatus": "Pending", "paymentDetails.refundAmount": currentOrder.totalAmount }
                : { paymentStatus: "Failed" })
            }
          },
          { session, new: true }
        );
        ```
     3. **Only if `updatedOrder` is non-null**, restore variant stock and release coupon reservation (`"Reserved" | "Used" → "Released"`) in the same transaction; if `null` (or `WriteConflict` occurs), abort immediately without restoring stock or coupons and retry on `WriteConflict`.
     4. **Race Outcomes:**
        - **Winner = Payment Processing (`Confirmed`, `Paid`):** Cancellation either encounters a `WriteConflict` (retrying from scratch, reading `paymentStatus: "Paid"`, and entering `"Pending"` refund) or `findOneAndUpdate` sees `paymentStatus` changed and retries. A paid order **always** enters the durable refund workflow.
        - **Winner = Cancellation (`Cancelled`, `Failed`):** Stock & coupons are restored once; an unpaid order does **not** trigger a refund. If Razorpay payment processing runs afterward, its `{ orderStatus: "Pending", paymentStatus: "Pending" }` update returns `null`, sees `{ orderStatus: "Cancelled", paymentStatus: "Failed" }`, and enters the **Late Capture Policy** (Section 5.3.4) without restoring stock twice.
2. **Atomic Refund Lock & Persisted Idempotency Key (Post-Commit):**
   - Generate UUID v4 `internalRefundId` and persist both `internalRefundId` and `refundRequestPayload` (`{ amount, receipt: internalRefundId, notes: { internalRefundId, orderNumber } }`) **before** calling Razorpay:
     ```js
     Order.findOneAndUpdate(
       { _id: order._id, paymentStatus: "Paid", orderStatus: "Cancelled", "paymentDetails.refundStatus": "Pending" },
       { $set: { "paymentDetails.refundStatus": "Initiated", "paymentDetails.internalRefundId": internalRefundId, "paymentDetails.refundRequestPayload": payload, "paymentDetails.refundInitiatedAt": new Date() } },
       { new: true }
     )
     ```
   - If `null` is returned, abort to prevent duplicate Razorpay refund requests.
3. **Monotonic Razorpay Refund Response Mapping (Regression-Safe for `Order` & `PaymentAnomaly`):**
   - `"Processed"` is strictly terminal for a refund—a delayed API response or timeout **must never** overwrite `"Processed"` back to `"Initiated"`, `"Failed"`, or `"Pending"`. All API response updates must use conditional atomic filters keyed by `internalRefundId`:
   - **`refund.status === "processed"`:** Atomically update `{ _id, "paymentDetails.internalRefundId": internalRefundId, "paymentDetails.refundStatus": { $in: ["Initiated", "Failed"] } }` → `$set: { "paymentDetails.refundId": refund.id, "paymentDetails.refundStatus": "Processed", "paymentDetails.status": "refunded", "paymentDetails.refundedAt": new Date(), paymentStatus: "Refunded" }`.
   - **`refund.status === "pending"` (API HTTP 200 with pending status):** Atomically update **only** `{ _id, "paymentDetails.internalRefundId": internalRefundId, "paymentDetails.refundStatus": "Initiated" }` → `$set: { "paymentDetails.refundId": refund.id }` (keeps `refundStatus: "Initiated"` and `Order.paymentStatus: "Paid"`, and never regresses if `refund.processed` webhook already arrived!).
   - **`refund.status === "failed"` or definitive `400` API error:** Atomically update **only** `{ _id, "paymentDetails.internalRefundId": internalRefundId, "paymentDetails.refundStatus": "Initiated" }` → `$set: { "paymentDetails.refundStatus": "Failed", "paymentDetails.refundFailureReason": reason }` (keeps `Order.paymentStatus: "Paid"`, and never overwrites `"Processed"`). Failed **order refunds** require Admin retry (`POST /api/admin/orders/:orderId/refund/retry`) and trigger a structured operational alert.
   - **Simultaneous API Response & Webhook / Uncertain Network Outcome (`timeout`, `5xx`, `409 Conflict`):** Because both the API handler and the `refund.processed`/`refund.failed` webhook handler guard on `internalRefundId` and `refundStatus !== "Processed"`, whichever finishes first sets `"Processed"` and the slower one becomes a safe no-op. On uncertain network outcomes (`timeout`, `5xx`, or `409 Conflict`), **do not transition to `"Failed"`**—leave `refundStatus: "Initiated"` and let recovery retry with the **exact same `X-Refund-Idempotency: internalRefundId` and identical `refundRequestPayload`** (or reconcile via `fetchMultipleRefund`).
4. **Admin Refund Retry (`POST /api/admin/orders/:orderId/refund/retry`) & Crash Recovery:**
   - **Atomic Retry Claim:** Atomically transition `{ _id: orderId, orderStatus: "Cancelled", paymentStatus: "Paid", "paymentDetails.refundStatus": "Failed" }` → `$set: { "paymentDetails.refundStatus": "Initiated", "paymentDetails.internalRefundId": newInternalRefundId, "paymentDetails.refundRequestPayload": newPayload, "paymentDetails.refundInitiatedAt": new Date() }, $unset: { "paymentDetails.refundFailureReason": 1 }`. If `null` is returned, return `409 REFUND_RETRY_NOT_ALLOWED` (prevents simultaneous admin retries).
   - **Startup & Periodic Recovery:** Query `{ orderStatus: "Cancelled", paymentStatus: "Paid", "paymentDetails.refundStatus": { $in: ["Pending", "Initiated"] } }`. For `"Pending"`, invoke the refund service; for stale `"Initiated"` (`> 2 minutes`), paginate `razorpay.payments.fetchMultipleRefund(razorpayPaymentId, { count: 100, skip })` (`skip += 100` until `< 100` items returned or `internalRefundId` is found) matching `refund.notes?.internalRefundId === order.paymentDetails.internalRefundId` (or `refund.receipt`) and apply the exact monotonic status mapping above, or retry with the **same `internalRefundId` and identical `refundRequestPayload`**.
5. **Anomaly Refund Workflow (`PaymentAnomaly` — Concurrency-Safe, Regression-Safe & Periodic Recovery):**
   - Handles `AMOUNT_OR_CURRENCY_MISMATCH`, `DUPLICATE_CAPTURE`, and `UNMATCHED_ORDER` captures independently of `Order.paymentStatus`.
   - **Atomic Creation:** Upsert `PaymentAnomaly` keyed by **unique `razorpayPaymentId`** (`$setOnInsert` with `anomalyId`, `refundStatus: "Pending"`, `capturedAmount`). Concurrent `/verify` and `/webhook` calls for the same captured payment resolve to the single `PaymentAnomaly` document without creating duplicate anomalies or refunds.
   - **Periodic Anomaly Recovery (`Pending`, Stale `Initiated`, `Failed`):** A periodic recovery job queries `PaymentAnomaly` for `{ refundStatus: { $in: ["Pending", "Initiated", "Failed"] } }`:
     - **`Pending`:** Atomically claim `"Pending" → "Initiated"` with a generated UUID v4 `internalRefundId` + `refundRequestPayload`, then call Razorpay with `X-Refund-Idempotency: internalRefundId`.
     - **Stale `Initiated` (`now - refundInitiatedAt > 2 minutes` — Uncertain Outcomes):** Paginate `razorpay.payments.fetchMultipleRefund(razorpayPaymentId, { count: 100, skip })` matching `internalRefundId`; if not yet processed or failed, retry using the **exact same `internalRefundId`, `refundRequestPayload`, and `X-Refund-Idempotency` header**.
     - **`Failed` (Definitive Rejections Only, `attempts < maxAnomalyRefundAttempts`):** Because `"Failed"` is entered **only** on a definitive rejection (`refund.failed` webhook or `400` API error), bounded automatic retries (`"Failed" → "Initiated"`) **must generate a new UUID v4 `internalRefundId` and `refundRequestPayload`** before calling Razorpay, while applying **monotonic conditional API/webhook updates** (`refundStatus: "Initiated"` guard for `pending`/`failed`, `refundStatus: { $in: ["Initiated", "Failed"] }` guard for `processed`) so `"Processed"` can never regress.

---

## 6. Schema Inventory & Decisions Requiring Approval

No Mongoose models have been modified yet.

### Schema Inventory (Existing vs. Proposed)

#### 1. `User` (`Backend/Models/user.js`)
- **Existing:** `name`, `email`, `password`, `phone`, `role` (`"customer" | "admin"`), `addresses[]`, `isActive`, `createdAt`, `updatedAt`.
- **Proposed:**
  - `tokenVersion: { type: Number, default: 0 }` (for atomic JWT invalidation on password change/reset and account status changes).
  - `resetPasswordToken: { type: String, select: false }`, `resetPasswordExpires: { type: Date, select: false }` (hidden by default; only explicitly selected during password reset).

#### 2. `Order` (`Backend/Models/order.js`)
- **Existing:**
  - Top-level: `orderNumber` *(existing unique index)*, `user`, `items[]`, `shippingAddress`, `subtotal`, `discount`, `couponCode`, `shippingCharge`, `totalAmount`, `paymentMethod`, `paymentStatus`, `orderStatus`, `createdAt`, `updatedAt`.
  - `paymentDetails` (all already exist): `provider`, `razorpayOrderId`, `razorpayPaymentId`, `razorpaySignature`, `status`, `paidAt`. *(Latest attempt status is stored in `paymentDetails.status`; no separate `paymentAttempts` array is proposed.)*
- **Proposed:**
  - Top-level: `paymentExpiresAt: Date`, `couponReservationStatus: { type: String, enum: ["None", "Reserved", "Used", "Released"], default: "None" }`, `cancellationReason: String`, `cancelledAt: Date`.
  - Partial unique index on `{ user: 1 }` for `{ paymentMethod: "Razorpay", orderStatus: "Pending", paymentStatus: "Pending" }`.
  - Inside `paymentDetails`: `orderCreationStatus: { type: String, enum: ["NotCreated", "Creating", "Created"], default: "NotCreated" }`, `creationAttemptId: String`, `orderCreationStartedAt: Date`, `internalRefundId: String`, `refundRequestPayload: Object`, `refundId: String`, `refundAmount: Number`, `refundStatus: { type: String, enum: ["None", "Pending", "Initiated", "Processed", "Failed"], default: "None" }`, `refundInitiatedAt: Date`, `refundedAt: Date`, `refundFailureReason: String`.

#### 3. `Coupon` (`Backend/Models/coupon.js`)
- **Existing:** `code`, `discountType`, `discountValue`, `minimumOrderAmount`, `maxDiscount`, `usageLimit`, `usedCount`, `startDate`, `expiryDate`, `isActive`, `createdAt`, `updatedAt`.
- **Proposed:** `perUserLimit: { type: Number, default: 1, min: 1 }` (`null` or `undefined` on older docs = unlimited per user).

#### 4. Other Existing Models (No Schema Changes Proposed)
- `Product`, `Category`, `Collection`, `Cart` *(note: `Cart.user` already has an existing `unique: true` index in `Backend/Models/cart.js`)*, `Wishlist`, `Review`.

#### 5. Proposed New Models
- **`PaymentAnomaly`** (`anomalyId` *(unique index)*, `type: "AMOUNT_OR_CURRENCY_MISMATCH" | "DUPLICATE_CAPTURE" | "UNMATCHED_ORDER"`, `orderId?`, `orderNumber?`, `razorpayOrderId`, `razorpayPaymentId` *(unique index)*, `expectedAmount?`, `capturedAmount`, `currency`, `reason`, `internalRefundId`, `refundRequestPayload`, `refundId`, `refundStatus: "Pending" | "Initiated" | "Processed" | "Failed"`, `attempts`, `refundInitiatedAt`, `refundedAt`, `refundFailureReason`).
- **`WebhookEvent`** (`eventId` *(from `req.headers["x-razorpay-event-id"]`, unique index)*, `eventType`, `orderId`, `normalizedPayload` *(strictly allowlisted PII-free fields: `eventType`, `razorpayOrderId`, `razorpayPaymentId`, `refundId`, `amount`, `currency`, `status`, `receipt`, `internalRefundId`, `orderNumber`)*, `status: "Received" | "Processing" | "Processed" | "Failed" | "Exhausted"`, `processingAttemptId`, `processingStartedAt`, `nextAttemptAt`, `processedAt`, `exhaustedAt`, `expiresAt` *(TTL index, e.g., 30 days)*, `attempts`, `lastError`).
- **`CouponUsage`** (`coupon`, `user`, `count`, unique `{ coupon: 1, user: 1 }` index).
- **`Counter`** (`name` *(unique index)*, `seq`) — Used for `orderNumber` generation **outside** the checkout transaction (gaps allowed) and for `"admin_status_lock"` serialization in `PATCH /api/admin/users/:userId/status`.
- **`SiteContent`** (`key` *(unique index)*, banners, announcement bar, and featured sections).
- **`StoreSettings`** (`key` *(unique index)*, shipping charge, free-shipping threshold, `codEnabled` toggle, and store contact info).
- **`ContactMessage`** — Customer contact form submissions (`name`, `email`, `subject`, `message`, `status`).
- **`NewsletterSubscriber`** — Newsletter subscriptions (`email` *(unique index)*, `isSubscribed`, `unsubscribeTokenHash` *(unique index; SHA-256 hash; never exposed)*, `subscribedAt`).

### Approved Business Decisions (Frozen)
1. **Pending Razorpay Expiry Window & Late Capture Policy:** `15 minutes` expiry window; **Auto-Refund Late Captures** (never re-open cancelled orders).
2. **One Pending Razorpay Order Per User Behavior:** Reuse existing active pending order if canonical snapshot is unchanged; atomically cancel and replace (restoring stock/coupons) if changed.
3. **Customer Cancellation Window:** Customers can self-cancel only while `orderStatus` is `Pending` or `Confirmed` (`Processing` restricted to Admin).
4. **Shipping Rules:** Default shipping fee `4900` paise (₹49); free-shipping threshold `99900` paise (₹999), evaluated on `subtotal - discount` (post-discount).
5. **Cloudinary Upload Method:** Signed client-side uploads (`POST /api/admin/uploads/signature`).
6. **Collection Deletion Behavior:** Soft-deactivate (`isActive: false`).
7. **Partial Refunds Policy:** **Full refunds only** for cancelled paid orders.
8. **Review Eligibility Policy:** **Only `Delivered` buyers** for the product can post reviews (`isVerifiedPurchase: true`).

---

## Change Log (V17)
1. **Webhook Worker Recovery (Sections 5.6.2 & 6):** Added unique `processingAttemptId` lease tokens to worker claims, required matching lease tokens on completion/failure updates, added a stale-exhaustion sweep for `Processing` events with `attempts >= maxAttempts`, and clarified `maxAttempts: 5` = 5 total attempts (1 initial + 4 retries with `30s`, `2m`, `10m`, `30m` backoff).
2. **Password Security (Section 3.3):** Updated `change-password` to atomically `$unset` `resetPasswordToken` and `resetPasswordExpires` alongside the password/hash and `tokenVersion` update, preserving concurrency safety against simultaneous reset-password requests.
3. **Duplicate Payment Capture Race (Section 5.6.1):** Added explicit fresh-read handling when normal confirmation returns `null`: safe `200` no-op for the same `razorpayPaymentId`, `DUPLICATE_CAPTURE` `PaymentAnomaly` + refund for a second `razorpayPaymentId`, and Late Capture Policy for expired/cancelled orders.
4. **Cart Selective Clearing (Section 5.2.4):** Required `__v`-guarded (`{ _id, __v }`, `$inc: { __v: 1 }`) updates with bounded 3-attempt retries on version conflicts, preserving post-checkout additions and never removing more than `orderedQty`.
5. **Last-Admin Lock (Section 3.3, Module 2 & Section 6):** Added explicit unique `{ name: 1 }` index on `Counter`, safe `E11000`/`WriteConflict` retry handling for initial lock upsert, and idempotent `200` no-op when `isActive` is unchanged (without incrementing `tokenVersion`).
6. **Refund Anomaly Recovery (Sections 5.7.3–5.7.5):** Distinguished uncertain network timeouts/`409` (`"Initiated"`, retaining the same `internalRefundId` + payload) from definitive rejections (`"Failed"`, generating a new `internalRefundId` on anomaly retries and requiring Admin retry + operational alerting for order refunds).
7. **Webhook Event Handling (Section 5.6.2):** Defined the supported Razorpay event-type allowlist, safe `200` no-op handling for valid unsupported events, and `refund.currency === "INR"` (or `anomaly.currency`) validation.
8. **Dashboard Currency (Module 13):** Restricted INR revenue/refund/net calculations to `PaymentAnomaly` records with `currency === "INR"` and reported non-INR anomalies separately under `nonInrAnomalies`.
9. **Documentation Consistency (Sections 2, 5.7, 6 & Modules 2, 3, 7):** Clarified percentage vs. fixed `Coupon.discountValue`, `Number.isSafeInteger` monetary validation, active-only wishlist handling, `$elemMatch` multi-variant price filtering, transactional `isDefault` address updates, unique indexes across `Order.orderNumber` and all new models, and paginated `fetchMultipleRefund` reconciliation.
