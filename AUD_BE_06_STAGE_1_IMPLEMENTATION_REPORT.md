# AUD-BE-06 Stage 1 — Forgot-Password Security Implementation Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa` (`HEAD`: `ba28e4f`, uncommitted changes preserved alongside `AUD-BE-01`)  
**Issue:** `AUD-BE-06` (Stage 1 only — Stage 2 durable delivery is **not** implemented)  
**Date:** 2026-12-29

---

## 1. Exact Files Changed

- **Modified:**
  - `Backend/utils/email.js` — added `parseSmtpTimeoutMs`, `getSmtpTimeouts`, and explicit Nodemailer `connectionTimeout`, `greetingTimeout`, `socketTimeout` settings.
  - `Backend/Controllers/authController.js` — moved `rawToken`/`hashedToken` generation outside `if (user)` for comparable CPU work, dispatched `sendEmail` asynchronously with non-sensitive `.catch()` logging, preserved uniform HTTP `200` response.
- **Added:**
  - `Backend/tests/forgotPassword.test.js` — 5 deterministic mocked unit tests (no real SMTP, no real DB).
- **Preserved intact:** Uncommitted `AUD-BE-01` changes (`sanitizeMiddleware.js`, `server.js`, `sanitizeQuery.test.js`, `integration.test.js`). Zero schema, index, env, queue, or dependency changes. Zero commits or pushes.

---

## 2. Before / After Forgot-Password Flow

- **Before:** `if (user)` ran `crypto.randomBytes` + `User.updateOne` + **`await sendEmail(...)`** (no SMTP timeouts). SMTP failure threw HTTP `500` revealing account existence; slow SMTP stalled the HTTP request; unregistered emails returned immediately with `200`.
- **After:** Both existing and non-existing paths generate `rawToken`/`hashedToken`. Existing active accounts execute `User.updateOne` and dispatch `sendEmail` asynchronously via `Promise.resolve().then(() => sendEmail(...)).catch(...)` (logging only `err.code || err.name || "UNKNOWN_ERROR"`). Both paths return the identical HTTP `200` body immediately.

---

## 3. SMTP Timeout Values (`Backend/utils/email.js`)

| Setting | Env Override | Default | Bounds | Reasoning |
|---|---|---:|---|---|
| `connectionTimeout` | `SMTP_CONNECTION_TIMEOUT_MS` | `5000 ms` | `1000–30000 ms` | Fail quickly if TCP/TLS connection cannot be established. |
| `greetingTimeout` | `SMTP_GREETING_TIMEOUT_MS` | `5000 ms` | `1000–30000 ms` | Fail quickly if SMTP server stalls before greeting. |
| `socketTimeout` | `SMTP_SOCKET_TIMEOUT_MS` | `10000 ms` | `1000–30000 ms` | Bound idle socket wait while comfortably accommodating normal sends; well under frontend 20s Axios timeout. |

Invalid, empty, non-finite, or non-positive overrides safely fall back to defaults; valid values are clamped to `[1000, 30000]` ms. No SMTP credentials are exposed.

---

## 4. Response Consistency Verification

- Existing active account → HTTP `200`, `{ success: true, message: "If an account with that email exists, a password reset link has been sent.", data: null }`.
- Non-existing account → identical HTTP `200` and exact body.
- Existing account + SMTP rejection → identical HTTP `200` and exact body; `next(err)` is **never** called.
- Validation for missing/invalid email format (`400`) remains unchanged.

---

## 5. Timing Mitigation & Remaining Limitations

- **Mitigated:** SMTP network round-trip is no longer on the HTTP response path, and `crypto.randomBytes(32)` + SHA-256 hashing now run on both existing and non-existing paths (no arbitrary delays added).
- **Remaining limitations (explicitly NOT solved in Stage 1):**
  1. `User.updateOne` still executes only when the user exists, so complete timing side-channel elimination is **not** claimed.
  2. Fire-and-forget dispatch is **not durable** — a process restart can lose an in-flight email.
  3. `.catch()` is **not a retry system** — transient SMTP failures require the user to request a new link.
  4. Concurrent forgot-password requests still overwrite `resetPasswordToken`, invalidating earlier links.

---

## 6. Reset-Token Security Verification

- Unchanged: 32-byte (256-bit) CSPRNG (`crypto.randomBytes(32).toString("hex")`), SHA-256 hashed before MongoDB storage, 15-minute expiry, `select: false`, single-use atomic consumption with `$unset` and `$inc: { tokenVersion: 1 }` in `resetPassword`.
- Raw token is never included in HTTP responses or stored in extra DB fields.

---

## 7. Logging Verification

- On simulated SMTP rejection containing recipient email and secret text in `err.message`, `forgotPassword` logged only `[ERROR] Password reset email dispatch failed (ETIMEDOUT)`.
- Test asserts captured logs contain **no** raw token, **no** hashed token, **no** reset URL, **no** recipient email, and **no** raw provider `err.message`.

---

## 8. Exact Test Commands & Results

1. **Backend unit tests** (`node --test tests/forgotPassword.test.js tests/emailService.test.js tests/sanitizeQuery.test.js tests/envValidation.test.js tests/dashboardStats.test.js`):
   - **Result:** **7 suites, 23 passed, 0 failed, 0 skipped** (exit `0`, `2.10s`).
   - All 5 new `AUD-BE-06` Stage 1 tests passed.
   - All 9 `AUD-BE-01` tests passed.
   - All 4 `emailService.test.js` tests passed.
2. **Backend integration suite** (`node --test tests/integration.test.js` against isolated `TEST_MONGO_URI` / `perfume_store_test`):
   - **Result:** **17 suites, 28 passed, 0 failed, 0 cancelled, 0 skipped** (exit `0`, `28.07s`).
   - Covers `authLimiter`, password reset, `tokenVersion` invalidation, and `AUD-BE-01` registration.

---

## 9. Known Unresolved Risks & Stage 2 Confirmation

- **Stage 2 durable delivery has NOT been implemented:** no `EmailJob`/`PasswordResetJob` model, no Redis/BullMQ, no automatic retries, and no token-lifecycle redesign were introduced.
- Unresolved: process-restart loss of in-flight reset email, lack of automatic retry on transient SMTP outage, `User.updateOne` DB-write timing difference, and concurrent request token overwrite.

---

## 10. Complete Git Diff (`AUD-BE-06` Stage 1 Files)

```diff
diff --git a/Backend/Controllers/authController.js b/Backend/Controllers/authController.js
index 76c8735..c8d4326 100644
--- a/Backend/Controllers/authController.js
+++ b/Backend/Controllers/authController.js
@@ -260,9 +260,12 @@ const forgotPassword = async (req, res, next) => {
         const normalizedEmail = await validateEmailWithMx(email);
         const user = await User.findOne({ email: normalizedEmail, isActive: { $ne: false } });
 
+        // Generate token material on both paths to keep CPU work comparable
+        // (Note: DB updateOne still differentiates existing accounts; Stage 1 does not claim full timing elimination.)
+        const rawToken = crypto.randomBytes(32).toString("hex");
+        const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");
+
         if (user) {
-            const rawToken = crypto.randomBytes(32).toString("hex");
-            const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");
             const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
 
             await User.updateOne(
@@ -278,12 +281,21 @@ const forgotPassword = async (req, res, next) => {
             const frontendBaseUrl = getFrontendUrl();
             const resetUrl = `${frontendBaseUrl}/reset-password/${rawToken}`;
 
-            await sendEmail({
-                to: user.email,
-                subject: "Password Reset Request",
-                text: `You requested a password reset. Open this link within 15 minutes to set a new password: ${resetUrl}`,
-                html: `<p>You requested a password reset.</p><p>Click <a href="${resetUrl}">here</a> within 15 minutes to set a new password.</p>`
-            });
+            // Stage 1: Dispatch asynchronously so SMTP latency/failure never blocks or alters HTTP 200.
+            // Limitation: non-durable across process restarts and no automatic retry (deferred to Stage 2).
+            Promise.resolve()
+                .then(() =>
+                    sendEmail({
+                        to: user.email,
+                        subject: "Password Reset Request",
+                        text: `You requested a password reset. Open this link within 15 minutes to set a new password: ${resetUrl}`,
+                        html: `<p>You requested a password reset.</p><p>Click <a href="${resetUrl}">here</a> within 15 minutes to set a new password.</p>`
+                    })
+                )
+                .catch((mailErr) => {
+                    const errTag = mailErr?.code || mailErr?.name || "UNKNOWN_ERROR";
+                    console.error(`[ERROR] Password reset email dispatch failed (${errTag})`);
+                });
         }
 
         return sendSuccess(res, {
diff --git a/Backend/utils/email.js b/Backend/utils/email.js
index 2b24fb8..728fed1 100644
--- a/Backend/utils/email.js
+++ b/Backend/utils/email.js
@@ -47,6 +47,38 @@ const validateEmailWithMx = async (email) => {
     return normalized;
 };
 
+const DEFAULT_SMTP_CONNECTION_TIMEOUT_MS = 5000;
+const DEFAULT_SMTP_GREETING_TIMEOUT_MS = 5000;
+const DEFAULT_SMTP_SOCKET_TIMEOUT_MS = 10000;
+const MIN_SMTP_TIMEOUT_MS = 1000;
+const MAX_SMTP_TIMEOUT_MS = 30000;
+
+const parseSmtpTimeoutMs = (rawValue, defaultMs) => {
+    if (rawValue === undefined || rawValue === null || String(rawValue).trim() === "") {
+        return defaultMs;
+    }
+    const parsed = Number(rawValue);
+    if (!Number.isFinite(parsed) || parsed <= 0) {
+        return defaultMs;
+    }
+    return Math.min(MAX_SMTP_TIMEOUT_MS, Math.max(MIN_SMTP_TIMEOUT_MS, Math.round(parsed)));
+};
+
+const getSmtpTimeouts = () => ({
+    connectionTimeout: parseSmtpTimeoutMs(
+        process.env.SMTP_CONNECTION_TIMEOUT_MS,
+        DEFAULT_SMTP_CONNECTION_TIMEOUT_MS
+    ),
+    greetingTimeout: parseSmtpTimeoutMs(
+        process.env.SMTP_GREETING_TIMEOUT_MS,
+        DEFAULT_SMTP_GREETING_TIMEOUT_MS
+    ),
+    socketTimeout: parseSmtpTimeoutMs(
+        process.env.SMTP_SOCKET_TIMEOUT_MS,
+        DEFAULT_SMTP_SOCKET_TIMEOUT_MS
+    )
+});
+
 let cachedTransporter = null;
 
 const getTransporter = () => {
@@ -58,10 +90,14 @@ const getTransporter = () => {
         return null;
     }
 
+    const timeouts = getSmtpTimeouts();
     cachedTransporter = nodemailer.createTransport({
         host: process.env.SMTP_HOST,
         port: Number(process.env.SMTP_PORT || 587),
         secure: String(process.env.SMTP_SECURE || "false").toLowerCase() === "true",
+        connectionTimeout: timeouts.connectionTimeout,
+        greetingTimeout: timeouts.greetingTimeout,
+        socketTimeout: timeouts.socketTimeout,
         auth: {
             user: process.env.SMTP_USER,
             pass: process.env.SMTP_PASS
@@ -94,4 +130,4 @@ const sendEmail = async ({ to, subject, text, html }) => {
     });
 };
 
-module.exports = { sendEmail, validateEmailWithMx };
+module.exports = { sendEmail, validateEmailWithMx, getSmtpTimeouts, parseSmtpTimeoutMs };
```
*(New test file `Backend/tests/forgotPassword.test.js` contains the 5 mocked regression tests listed above.)*
