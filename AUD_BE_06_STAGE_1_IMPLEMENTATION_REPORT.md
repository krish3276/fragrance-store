# AUD-BE-06 Stage 1 — Forgot-Password Security Implementation Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa` (uncommitted account-enumeration correction; Stage 1 prior changes preserved alongside `AUD-BE-01`)  
**Issue:** `AUD-BE-06` (Stage 1 only — Stage 2 durable delivery is **not** implemented)  
**Date:** 2026-12-30

---

## 1. Exact Files Changed

- **Modified:**
  - `Backend/utils/email.js` — (prior Stage 1 change) added `parseSmtpTimeoutMs`, `getSmtpTimeouts`, and explicit Nodemailer `connectionTimeout`, `greetingTimeout`, `socketTimeout` settings.
  - `Backend/Controllers/authController.js` — moved `rawToken`/`hashedToken` generation outside `if (user)` for comparable CPU work, dispatched `sendEmail` asynchronously with non-sensitive `.catch()` logging, and **final correction:** wrapped account-specific `User.updateOne()`, `getFrontendUrl()`, reset URL preparation, and email dispatch scheduling in `try/catch` with `getSafeErrorCategory()` so account-specific failures always return the generic HTTP `200` without dispatching email or leaking sensitive details.
  - `Backend/tests/forgotPassword.test.js` — expanded from 5 to **9** deterministic mocked unit tests (no real SMTP, no real DB) covering `User.updateOne()` rejection, reset-email preparation failure, unsafe error code sanitization, and preserved outer handling for `User.findOne()` outages.
- **Preserved intact:** `AUD-BE-01` changes. Zero schema, index, env, queue, or dependency changes. Zero commits or pushes.

---

## 2. Before / After Forgot-Password Flow

- **Before Stage 1:** `if (user)` ran `crypto.randomBytes` + `User.updateOne` + **`await sendEmail(...)`** (no SMTP timeouts). SMTP failure threw HTTP `500` revealing account existence; slow SMTP stalled the HTTP request; unregistered emails returned immediately with `200`.
- **After Stage 1 initial:** `rawToken`/`hashedToken` moved outside `if (user)` and `sendEmail` dispatched asynchronously, but `await User.updateOne(...)` and `getFrontendUrl()` remained outside an inner `try/catch`, so a failure in the `if (user)` branch could still propagate to `next(error)` (HTTP `500`) only when an active account existed.
- **After Stage 1 final correction:** Both existing and non-existing paths generate `rawToken`/`hashedToken` before the branch. Inside `if (user)`, `expiresAt`, `User.updateOne(...)`, `getFrontendUrl()`, `resetUrl`, and `Promise.resolve().then(() => sendEmail(...)).catch(...)` are wrapped in `try/catch` tracking `stage` (`reset_token_update` vs `reset_email_preparation`). Any failure logs only `[ERROR] Password reset <stage> failed (<SAFE_CATEGORY>)` and falls through to the identical HTTP `200` response without calling `sendEmail` if `User.updateOne()` fails. Unrelated failures before account lookup (missing email `400`, `validateEmailWithMx`, `User.findOne`) continue to use existing validation / `next(error)` handling.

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
- Existing account + `User.updateOne()` rejection → identical HTTP `200` and exact body; `next(err)` is **never** called; `sendEmail` is **never** called.
- Existing account + reset-email preparation failure (`getFrontendUrl()` throwing) → identical HTTP `200` and exact body; `next(err)` is **never** called; `sendEmail` is **never** called.
- Validation for missing/invalid email format (`400`) and general lookup outages (`User.findOne` rejection → `next(error)`) remain unchanged.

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

- Error tags are sanitized via `getSafeErrorCategory(err)`, which accepts only `/^[A-Za-z0-9_]+$/` on `err?.code || err?.name` and otherwise falls back to `"UNKNOWN_ERROR"`.
- On simulated SMTP rejection containing recipient email and secret text in `err.message`, `forgotPassword` logged only `[ERROR] Password reset email dispatch failed (ETIMEDOUT)`.
- On simulated `User.updateOne()` rejection containing recipient email, hashed token, reset URL, and raw DB error message, `forgotPassword` logged only `[ERROR] Password reset reset_token_update failed (MongoServerError)`.
- On simulated `getFrontendUrl()` failure, `forgotPassword` logged only `[ERROR] Password reset reset_email_preparation failed (ENV_INVALID)`.
- On simulated unsafe `err.code` (`"exists@example.com /reset-password/raw"`), `forgotPassword` logged only `[ERROR] Password reset reset_token_update failed (UNKNOWN_ERROR)`.
- Tests assert captured logs contain **no** raw token, **no** hashed token, **no** reset URL, **no** recipient email, and **no** raw provider/DB error messages.

---

## 8. Exact Test Commands & Results

1. **Backend unit tests** (`node --test tests/forgotPassword.test.js tests/emailService.test.js tests/sanitizeQuery.test.js tests/envValidation.test.js tests/dashboardStats.test.js`):
   - **Result:** **7 suites, 27 passed, 0 failed, 0 cancelled, 0 skipped** (exit `0`, `3909.48ms`).
   - All 9 `AUD-BE-06` Stage 1 tests in `forgotPassword.test.js` passed (8 controller tests + 1 SMTP timeout config test).
   - All 9 `AUD-BE-01` tests passed.
   - All 4 `emailService.test.js` tests passed.
   - All 3 `envValidation.test.js` tests passed.
   - All 2 `dashboardStats.test.js` tests passed.

---

## 9. Known Unresolved Risks & Stage 2 Confirmation

- **Stage 2 durable delivery has NOT been implemented:** no `EmailJob`/`PasswordResetJob` model, no Redis/BullMQ, no automatic retries, and no token-lifecycle redesign were introduced.
- Unresolved: process-restart loss of in-flight reset email, lack of automatic retry on transient SMTP outage, `User.updateOne` DB-write timing difference, and concurrent request token overwrite.

---

## 10. Complete Git Diff (Final Account-Enumeration Correction)

```diff
diff --git a/Backend/Controllers/authController.js b/Backend/Controllers/authController.js
index c8d4326..2af7b3f 100644
--- a/Backend/Controllers/authController.js
+++ b/Backend/Controllers/authController.js
@@ -241,6 +241,13 @@ const changePassword = async (req, res, next) => {
     }
 };
 
+const getSafeErrorCategory = (err) => {
+    const candidate = err?.code || err?.name;
+    return typeof candidate === "string" && /^[A-Za-z0-9_]+$/.test(candidate)
+        ? candidate
+        : "UNKNOWN_ERROR";
+};
+
 /**
  * POST /api/auth/forgot-password
  * Generates a single-use SHA-256-hashed reset token (15-min expiry) and emails the reset link.
@@ -266,36 +273,43 @@ const forgotPassword = async (req, res, next) => {
         const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");
 
         if (user) {
-            const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
-
-            await User.updateOne(
-                { _id: user._id },
-                {
-                    $set: {
-                        resetPasswordToken: hashedToken,
-                        resetPasswordExpires: expiresAt
+            let stage = "reset_token_update";
+            try {
+                const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
+
+                await User.updateOne(
+                    { _id: user._id },
+                    {
+                        $set: {
+                            resetPasswordToken: hashedToken,
+                            resetPasswordExpires: expiresAt
+                        }
                     }
-                }
-            );
-
-            const frontendBaseUrl = getFrontendUrl();
-            const resetUrl = `${frontendBaseUrl}/reset-password/${rawToken}`;
-
-            // Stage 1: Dispatch asynchronously so SMTP latency/failure never blocks or alters HTTP 200.
-            // Limitation: non-durable across process restarts and no automatic retry (deferred to Stage 2).
-            Promise.resolve()
-                .then(() =>
-                    sendEmail({
-                        to: user.email,
-                        subject: "Password Reset Request",
-                        text: `You requested a password reset. Open this link within 15 minutes to set a new password: ${resetUrl}`,
-                        html: `<p>You requested a password reset.</p><p>Click <a href="${resetUrl}">here</a> within 15 minutes to set a new password.</p>`
-                    })
-                )
-                .catch((mailErr) => {
-                    const errTag = mailErr?.code || mailErr?.name || "UNKNOWN_ERROR";
-                    console.error(`[ERROR] Password reset email dispatch failed (${errTag})`);
-                });
+                );
+
+                stage = "reset_email_preparation";
+                const frontendBaseUrl = getFrontendUrl();
+                const resetUrl = `${frontendBaseUrl}/reset-password/${rawToken}`;
+
+                // Stage 1: Dispatch asynchronously so SMTP latency/failure never blocks or alters HTTP 200.
+                // Limitation: non-durable across process restarts and no automatic retry (deferred to Stage 2).
+                Promise.resolve()
+                    .then(() =>
+                        sendEmail({
+                            to: user.email,
+                            subject: "Password Reset Request",
+                            text: `You requested a password reset. Open this link within 15 minutes to set a new password: ${resetUrl}`,
+                            html: `<p>You requested a password reset.</p><p>Click <a href="${resetUrl}">here</a> within 15 minutes to set a new password.</p>`
+                        })
+                    )
+                    .catch((mailErr) => {
+                        const errTag = getSafeErrorCategory(mailErr);
+                        console.error(`[ERROR] Password reset email dispatch failed (${errTag})`);
+                    });
+            } catch (accountErr) {
+                const errTag = getSafeErrorCategory(accountErr);
+                console.error(`[ERROR] Password reset ${stage} failed (${errTag})`);
+            }
         }
 
         return sendSuccess(res, {
```
*(Modified test file `Backend/tests/forgotPassword.test.js` adds 4 regression tests covering `User.updateOne()` rejection, reset-email preparation failure, unsafe error code sanitization, and preserved outer `User.findOne()` error handling.)*
