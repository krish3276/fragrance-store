# AUD-BE-07 — Stage 1 Newsletter Delivery Reliability Implementation Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Issue:** `AUD-BE-07` (Option B — Stage 1 only; Stage 2 durable delivery is **not** implemented)  
**Date:** 2026-12-30

---

## 1. Exact Files Changed

- **Modified:**
  - `Backend/services/emailService.js` — added `getSafeErrorCategory()` and `sendNewsletterWelcomeEmail()` using `wrapAureliaLayout` and `escapeHtml`. No unrelated email templates altered.
  - `Backend/Controllers/storefrontController.js` — replaced inline `await sendEmail(...)` with atomic `{ email: normalizedEmail, isSubscribed: false }` + `upsert: true` handling, strict `isDuplicateEmailError()` inspection, non-blocking `Promise.resolve().then(() => sendNewsletterWelcomeEmail(...)).catch(...)`, and safe error-category logging.
- **Added:**
  - `Backend/tests/newsletterSubscribe.test.js` — 11 deterministic mocked unit tests.
  - `Backend/tests/newsletterConcurrency.test.js` — 3 real isolated MongoDB (`TEST_MONGO_URI`) concurrency tests.
- **Preserved intact:** All uncommitted `AUD-BE-01` and `AUD-BE-06` changes. Zero schema/index/dependency/rate-limiter/env changes. Zero commits or pushes. No real SMTP delivery.

---

## 2. How Atomic Subscription Handling Works

`subscribeNewsletter` executes a single atomic MongoDB operation:

```javascript
const subscribedDoc = await NewsletterSubscriber.findOneAndUpdate(
    { email: normalizedEmail, isSubscribed: false },
    {
        $set: {
            email: normalizedEmail,
            isSubscribed: true,
            unsubscribeTokenHash,
            subscribedAt: new Date()
        }
    },
    { upsert: true, returnDocument: "after" }
);
```

- **New subscriber:** Filter matches nothing; `upsert: true` inserts the doc with `isSubscribed: true`, stores SHA-256 `unsubscribeTokenHash`, returns the doc → schedules **1** welcome email asynchronously.
- **Previously unsubscribed (`isSubscribed: false`):** Filter matches atomically; updates `isSubscribed: true`, rotates `unsubscribeTokenHash`, updates `subscribedAt`, returns the doc → schedules **1** welcome email asynchronously.
- **Already-active (`isSubscribed: true`):** Filter matches nothing; `upsert: true` attempts insert and hits MongoDB's unique `email` index (`E11000`, `keyPattern: { email: 1 }`). `isDuplicateEmailError(dbErr)` catches **only** single-key `email` collisions, skips email dispatch, leaves `unsubscribeTokenHash` and `subscribedAt` untouched, and returns the identical HTTP `201`.
- **Unrelated DB errors / unrelated `E11000`:** Non-`11000` errors, `unsubscribeTokenHash` collisions, compound-key `E11000`, or `E11000` missing key metadata are re-thrown to `next(error)` without scheduling an email.
- **Post-persistence email preparation/dispatch errors:** Wrapped in `try/catch` and `.catch()`, logged strictly via `getSafeErrorCategory()` (`/^[A-Za-z0-9_]+$/`, else `"UNKNOWN_ERROR"`). HTTP `201` confirms subscription persistence only, not email delivery.

---

## 3. Exact Test Commands & Complete Results

### A. Backend Unit Tests (Mocked)

Command:
```powershell
Set-Location e:\fragrance-store\Backend; node --test tests/newsletterSubscribe.test.js tests/forgotPassword.test.js tests/emailService.test.js tests/sanitizeQuery.test.js tests/envValidation.test.js tests/dashboardStats.test.js
```

Result: **8 suites, 38 passed, 0 failed, 0 cancelled, 0 skipped** (`1883.39ms`, exit `0`).
- All **11** new `AUD-BE-07` mocked tests in `newsletterSubscribe.test.js` passed:
  1. New subscriber + SMTP success (`201`, SHA-256 hash stored, Aurelia-layout email sent once).
  2. New subscriber + SMTP rejection (`201`, persisted, no `next(err)`, sanitized `ETIMEDOUT` log).
  3. Slow/hung SMTP (non-blocking `201`).
  4. Already-active subscriber (identical `201`, token & `subscribedAt` unchanged, no email).
  5. Previously unsubscribed user (reactivated, new token hash, exactly 1 email).
  6. Database upsert failure (propagated to `next(error)`, no email).
  7. Unrelated `E11000` (non-email index or missing key metadata propagated to `next(error)`, no email).
  8. Invalid email (`400`, no DB write, no email).
  9. Unsafe `err.code` sanitized to `UNKNOWN_ERROR` in `sendNewsletterWelcomeEmail`.
  10. Unsubscribe flow works with raw token from welcome email.
  11. Email preparation failure after persistence still returns `201` and logs safely.
- All **9** `AUD-BE-06` Stage 1 tests passed.
- All **9** `AUD-BE-01` tests passed.
- All **4** `emailService.test.js`, **3** `envValidation.test.js`, and **2** `dashboardStats.test.js` tests passed.

### B. Real MongoDB Concurrency Evidence (`TEST_MONGO_URI`)

Command:
```powershell
Set-Location e:\fragrance-store\Backend; node --test tests/newsletterConcurrency.test.js
```

Result: **1 suite, 3 passed, 0 failed, 0 cancelled, 0 skipped** (`2545.62ms`, exit `0`).
- **8 concurrent first-time subscriptions** against real MongoDB (`NewsletterSubscriber.syncIndexes()` active):
  - All 8 returned HTTP `201` with identical generic message and `nextCalled === false`.
  - Exactly **1** document persisted in `newsletter_subscribers`.
  - Exactly **1** welcome email dispatched; raw token matched stored SHA-256 hash and unsubscribed cleanly (`200`).
- **8 concurrent re-subscriptions** of an unsubscribed user (`isSubscribed: false`):
  - All 8 returned HTTP `201` with `nextCalled === false`.
  - Exactly **1** document, **1** token rotation, and **1** welcome email dispatched.
- **5 concurrent requests** for an already-active subscriber (`isSubscribed: true`):
  - All 5 returned HTTP `201`.
  - `unsubscribeTokenHash` and `subscribedAt` remained unchanged; **0** welcome emails sent.

---

## 4. Remaining Limitations & Stage 2 Deferral

- **Not durable across process restarts:** Fire-and-forget dispatch can lose a welcome email if the process exits after DB upsert and before SMTP completes.
- **No automatic retries / dead-letter observability:** Transient SMTP failures require manual intervention or a future durable queue (`EmailJob` outbox).
- **No timing-side-channel elimination claimed:** Unique-index `E11000` vs insert/update work takes slightly different DB paths; no arbitrary delays were added.
- **Shared rate limiter & token expiry unchanged:** `publicFormLimiter` and non-expiring `unsubscribeTokenHash` were kept out of scope as requested.
- **Stage 2 deferred:** No `EmailJob` model, queue, retry worker, or Redis infrastructure was introduced.
