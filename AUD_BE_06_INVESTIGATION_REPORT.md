# AUD-BE-06 — Forgot-Password Security Investigation Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa` (`HEAD`: `ba28e4f` + uncommitted `AUD-BE-01` changes)  
**Issue:** `AUD-BE-06` — Forgot-password account enumeration & SMTP failure handling  
**Date:** 2026-12-29  
**Mode:** Strictly Read-Only Investigation (no source, DB, env, or SMTP changes)

---

## 1. Confirmed Root Causes

1. **Account Enumeration via SMTP Failure Response (`Backend/Controllers/authController.js:263-294`):**
   - For unregistered (or inactive) email addresses, `if (user)` is skipped and the endpoint returns HTTP `200` with `"If an account with that email exists, a password reset link has been sent."`.
   - For registered active accounts, `forgotPassword` executes `await sendEmail(...)` synchronously. Any SMTP error, outage, or misconfiguration throws into `catch (error) { return next(error); }` (`line 293`), returning HTTP `500` — **directly proving the account exists**.
2. **Response-Time Side-Channel (`authController.js:263-286`):**
   - Even when SMTP succeeds, registered active accounts perform `crypto.randomBytes` + `User.updateOne` + **network SMTP handshake/send**, whereas unregistered emails return immediately after `User.findOne`. This creates a large, measurable latency gap (typically tens to hundreds of milliseconds or seconds).
3. **Missing Nodemailer Timeouts (`Backend/utils/email.js:61-69`):**
   - `nodemailer.createTransport(...)` configures no `connectionTimeout`, `greetingTimeout`, or `socketTimeout`. A slow or hung SMTP server can stall the HTTP request indefinitely (well past the frontend's 20-second Axios timeout in `frontend/src/api/api.js`).
4. **No Durable Delivery or Retry (`authController.js:281-286`, `utils/email.js:76-94`):**
   - Password-reset emails are sent directly inline inside the HTTP request. If SMTP fails or the process restarts mid-request, the email is lost while the newly generated `resetPasswordToken` remains written in MongoDB (`lines 268-276`).
5. **Concurrent Requests Overwrite Reset Tokens (`authController.js:268-276`):**
   - Repeated/concurrent submissions overwrite `resetPasswordToken` and `resetPasswordExpires` without checking for a recent active token, silently invalidating an earlier emailed link.

---

## 2. Exact Source Files & Line Numbers

- **`Backend/Controllers/authController.js:248-295`** — `forgotPassword` controller (validation, MX check, user lookup, token generation, DB write, awaited `sendEmail`, uniform `200` response).
- **`Backend/Controllers/authController.js:301-357`** — `resetPassword` controller (SHA-256 hash lookup, atomic `findOneAndUpdate` consuming token, `$unset` fields, `$inc: { tokenVersion: 1 }`).
- **`Backend/routes/authRoutes.js:21-22`** — mounts `POST /forgot-password` and `POST /reset-password/:token` behind `authLimiter`.
- **`Backend/Middleware/rateLimitMiddleware.js:18-22`** — `authLimiter`: `10` requests per `15` minutes per IP (`windowMs: 15 * 60 * 1000`, in-memory store).
- **`Backend/utils/email.js:10-48`** — `validateEmailWithMx` (regex + `dns.resolveMx` with 6s timeout).
- **`Backend/utils/email.js:52-95`** — `getTransporter` (no SMTP timeouts) and `sendEmail`.
- **`Backend/Models/user.js:93-100`** — `resetPasswordToken` and `resetPasswordExpires`, both `select: false`; no index on `resetPasswordToken` (tracked in `AUD-DB-01`).
- **`frontend/src/pages/ForgotPasswordPage.jsx:24-36`** — calls `POST /auth/forgot-password`; displays `res.data.message` on `200` or generic error banner on non-`2xx`.
- **`Backend/workers/backgroundWorkers.js:81-120+`** — existing MongoDB-backed durable queue pattern (`WebhookEvent` with `processingAttemptId` lease fencing, stale-processing recovery, backoff, max attempts, TTL cleanup).
- **`Backend/tests/integration.test.js:154-175`** — only verifies `forgot-password` returns `200` (with SMTP deleted/mocked); does **not** test non-existing accounts, SMTP failure/timeout, timing, or token leakage.

---

## 3. Current Request Flow

```text
POST /api/auth/forgot-password { email }
  -> sanitizeMiddleware (body/params; query parser handles req.query)
  -> authLimiter (10 req / 15m per IP, in-memory)
  -> Check email present (400 VALIDATION_ERROR if missing)
  -> validateEmailWithMx(email) (regex + DNS MX lookup, 6s timeout; 400 on failure)
  -> User.findOne({ email: normalizedEmail, isActive: { $ne: false } })
  -> IF user exists:
       1. rawToken = crypto.randomBytes(32).toString("hex")
       2. hashedToken = sha256(rawToken)
       3. User.updateOne({ _id }, { $set: { resetPasswordToken: hashedToken, resetPasswordExpires: now + 15m } })
       4. await sendEmail({ to, subject, text, html })   <-- NO TIMEOUT; THROWS 500 ON FAILURE
  -> ELSE:
       returns immediately (large timing delta vs. existing user)
  -> 200 OK { message: "If an account with that email exists, a password reset link has been sent." }
```

---

## 4. Security Findings Summary

| Area | Assessment |
|---|---|
| **HTTP response uniformity** | Identical `200` body when SMTP succeeds; **BROKEN on SMTP failure** (registered → `500`, unregistered → `200`). |
| **Timing side-channel** | **CONFIRMED.** Registered path runs `updateOne` + SMTP round-trip; unregistered path skips both. Note: uniform responses alone do **not** eliminate timing enumeration. |
| **Reset token strength** | **STRONG.** 32 bytes (256-bit) CSPRNG (`crypto.randomBytes`), SHA-256 hashed before storage, 15-min expiry, `select: false`, single-use atomic `$unset` + `$inc: { tokenVersion: 1 }`. |
| **Rate limiting** | **PRESENT (`authLimiter`: 10/15m per IP).** Caveat: in-memory store (single-instance only, `AUD-RISK-02`). |
| **Sensitive data exposure** | No reset token or password returned in API responses or logged by `authController`. In non-production dev mode, `utils/email.js:84` logs only `To` and `Subject` (not body/token). |
| **Concurrent requests** | Second request overwrites `resetPasswordToken` in place, invalidating the first link silently. |
| **HTML safety** | `resetUrl` uses `getFrontendUrl()` + hex `rawToken` (safe today). |

---

## 5. Email Reliability Findings

- **Controller waits for SMTP:** Yes (`await sendEmail(...)`).
- **SMTP down / hung:** Throws HTTP `500` (if rejected) or hangs indefinitely (no Nodemailer timeouts configured).
- **DB consistency on email failure:** `resetPasswordToken` and `resetPasswordExpires` remain persisted even though the user never received the email.
- **Process restart:** Pending in-flight SMTP send is lost.
- **Existing durable queue infrastructure:** Aurelia **already has** a clean MongoDB-backed durable worker pattern (`WebhookEvent` + `runWebhookWorker` in `Backend/workers/backgroundWorkers.js`) with lease fencing (`processingAttemptId`), stale recovery, exponential backoff, max attempts, and TTL cleanup.
- **Token-expiry / stale-token retry hazard:** If a background job retries sending a pre-generated `rawToken`, it must verify the token has **not** expired, been consumed, or been overwritten by a newer request — OR generate the token *when the worker claims the job* (clearing any temporary secret immediately after send / expiry).

---

## 6. Recommended Remediation Options (Comparison)

| Option | Approach | Trade-offs |
|---|---|---|
| **Option A — Minimal Safe Immediate Fix (Recommended First Step)** | 1. Add bounded SMTP timeouts (`connectionTimeout`, `greetingTimeout`, `socketTimeout`) in `Backend/utils/email.js`.<br>2. In `forgotPassword`, **always** return the identical HTTP `200` message even if SMTP fails (catch and log error without revealing account existence or token).<br>3. Dispatch SMTP asynchronously after returning (or inside a bounded wrapper with explicit `.catch()` logging) to reduce response-time delta — **clearly documented as NOT durable across process restarts**. | Minimal diff (2 files), zero schema/model changes, immediately closes HTTP `500` enumeration and major timing delta, prevents hung requests. Does **not** survive process restarts or auto-retry failed SMTP. |
| **Option B — Durable DB-Backed Email Job (Phase 2 Enhancement)** | Add a small `EmailJob` / `PasswordResetJob` collection reusing the `WebhookEvent` worker pattern (`processingAttemptId` lease, backoff, max attempts, TTL). Generate token **inside the worker** (or store short-lived encrypted token cleared on `Sent`/`Exhausted`) and check `user.isActive !== false` + expiry before sending. | Survives restarts, supports bounded retries, completely eliminates SMTP timing from the HTTP request, avoids external Redis/BullMQ infrastructure. Requires a new model, encryption/token-lifecycle design, and worker loop updates. |

**Recommendation:** Implement **Option A** first if the priority is fixing the confirmed `AUD-BE-06` enumeration/timeout bug with minimal risk; evaluate **Option B** only if guaranteed retry/delivery across restarts is required for launch (never treat bare fire-and-forget `.catch()` as durable delivery).

---

## 7. Required Regression Tests (Mocked SMTP Only)

1. Existing active account receives generic `200` response.
2. Non-existing account receives the **exact same** status code and message.
3. Simulated SMTP error/rejection does **not** return `500` or reveal account existence.
4. Simulated SMTP timeout hits Nodemailer timeout / bounded failure handling without hanging indefinitely.
5. Reset token is 64-hex-char CSPRNG, stored SHA-256 hashed, expires in ~15 min, and is `select: false`.
6. `authLimiter` enforces `429` after 10 requests in 15 minutes.
7. Concurrent forgot-password requests behave deterministically without crashing (and document whether overwriting or reusing an active token is chosen).
8. *(If Option B chosen)* Worker retries on transient SMTP failure and skips expired/overwritten/inactive requests.
9. API responses and captured error logs contain no password, `rawToken`, or `hashedToken`.

---

## 8. Unresolved Design Decisions

1. Choose **Option A** (immediate bounded fix, non-durable) vs. **Option B** (durable DB-backed job reusing `WebhookEvent` pattern).
2. Decide on **concurrent requests**: overwrite token (current behavior), or skip issuing a new token if one was created in the last N seconds (cooldown).
3. Decide SMTP timeout values (`connectionTimeout`, `greetingTimeout`, `socketTimeout`) appropriate for the chosen SMTP provider.

---

*Stopped after creating this investigation report. No source files were modified.*
