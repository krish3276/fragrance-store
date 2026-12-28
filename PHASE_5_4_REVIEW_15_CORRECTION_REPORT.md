# Phase 5.4 — Review 15 Correction Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Target Document:** `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md`  
**Date:** 2026-12-28

> [!NOTE]
> Phase 5.4 is **not** declared approved here. Independent review of the updated runbook is required before closure.

---

## 1. Summary of Review 15 Corrections

1. **Finding 1 — S3 Cleanup Final Verification (`Remove-IncompleteS3Backup`, Section 2):**
   - Extracted Phases A, B, and C into a local `Get-S3BackupPrefixInventory` helper inside `Remove-IncompleteS3Backup`.
   - After the 3rd deletion pass finishes, the function now performs a final complete enumeration (`list-object-versions`, `list-objects-v2`, `list-multipart-uploads`) under the exact `backups/$BackupId/` prefix.
   - Returns success **only** when all three enumerations are empty — even if pass 3 deleted the final resources — and continues to fail closed if enumeration fails, pagination is incomplete/looping, or resources remain.

2. **Finding 2 — Unexpected Collection Detection (`Invoke-PostRestoreVerification`, Section 4):**
   - Filtered `actualCols` to exclude `system.*` (matching Section 3 source inventory capture) and built `expectedColNames`.
   - Separately reported `Missing collection: <name>` and `Unexpected collection: <name>` in `report.failures` and `report.collections` (`result: 'FAIL'`), failing verification on either condition while preserving exact document-count and full index-definition checks.

3. **Finding 3 — Remove Hardcoded Restore Backup ID (Section 4):**
   - Replaced the hardcoded sample `$backupId` in the authoritative restore workflow with required operator-supplied `AURELIA_RESTORE_BACKUP_ID`.
   - Added `AURELIA_RESTORE_BACKUP_ID` to `$requiredRestoreEnv`, trimmed it, and rejected missing, blank, or malformed values against `$BACKUP_ID_REGEX` before any S3 download.

4. **Finding 4 — Restore Lease Retention & Cleanup (Sections 4 & 5):**
   - Updated `Invoke-LeaseTransition` to set a 30-day audit retention timestamp (`deletedExpireAtUtc = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)`) when transitioning a lease to `state: 'deleted'`.
   - Added Step 4 in `Invoke-RestoreLeaseReaper` to query `state: 'deleted'` records with `deletedExpireAtUtc <= now`, validate full identity (`Test-ValidLeaseIdentity`), and `deleteOne` only with exact identity + `state: 'deleted'` + `deletedExpireAtUtc <= now` — never touching `active`, `verifying`, or unresolved `deleting` leases.
   - Documented the 30-day retention policy and optional partial TTL index (`{ deletedExpireAtUtc: 1 }, { expireAfterSeconds: 0, partialFilterExpression: { state: 'deleted' } }`) in Section 5.

5. **Finding 5 — Enforce Backup Write-Pause Precondition (Section 3):**
   - Added `AURELIA_BACKUP_WRITES_PAUSED` to `$requiredEnv` and validated `$env:AURELIA_BACKUP_WRITES_PAUSED -cne "true"` **before** inventory capture.
   - Explicitly noted that this acknowledgement does **not** independently prove writes are paused; all application writes must remain paused from inventory capture until `mongodump` completes.
   - Preserved the Atlas M10+ Cloud Backup Snapshots / PITR alternative for live zero-downtime backups.

---

## 2. Static & Mocked Verification Results

| Check | Scope | Actual Result |
|---|---|---|
| PowerShell AST (`Parser::ParseInput`, UTF-8) | All 5 PowerShell code blocks | **5/5 AST OK** (0 errors) |
| Node `vm.Script` JS syntax | All 16 embedded `mongosh --eval` JS snippets | **16/16 VM Script OK** (0 errors) |
| Mocked harness (`verify_runbook_r15_mocks.ps1`) | Findings 1–5 (cleanup final verification, collection mismatch, required backup ID, `deleted` lease retention/purge, write-pause precondition) | **16/16 passed, 0 failed** |

### Exact Mocked Harness Output
```text
PASS: F1: S3 cleanup succeeds when pass 3 deletes the last resources and final verification (call #4) is empty
PASS: F1: S3 cleanup fails closed when resources remain after final verification
PASS: F1: Failed enumeration never reports successful cleanup
PASS: F2: Exact match, missing collection, unexpected collection, and both together verified
PASS: F3: No hardcoded sample backupId remains in authoritative restore workflow
PASS: F3: Valid AURELIA_RESTORE_BACKUP_ID accepted
PASS: F3: Missing AURELIA_RESTORE_BACKUP_ID rejected
PASS: F3: Blank AURELIA_RESTORE_BACKUP_ID rejected
PASS: F3: Malformed AURELIA_RESTORE_BACKUP_ID rejected
PASS: F4: Invoke-LeaseTransition sets 30-day deletedExpireAtUtc on state 'deleted'
PASS: F4: Reaper Step 4 purges only valid identity-verified expired 'deleted' lease
PASS: F4: Reaper Step 4 rejects malformed 'deleted' lease record with alert
PASS: F5: AURELIA_BACKUP_WRITES_PAUSED='true' accepted
PASS: F5: Missing AURELIA_BACKUP_WRITES_PAUSED rejected
PASS: F5: AURELIA_BACKUP_WRITES_PAUSED='false' rejected
PASS: F5: AURELIA_BACKUP_WRITES_PAUSED='TRUE' (wrong case) rejected
TOTAL: passed=16 failed=0
```

---

## 3. Unexecuted Real Operations & Limitations

- **Static & mock validation only:** No real `mongodump`, `mongorestore`, `dropDatabase()`, live `mongosh` queries, AWS S3 API calls, Atlas/lifecycle provisioning, or Git commit/push were executed.
- **Operator-verified write pause:** `AURELIA_BACKUP_WRITES_PAUSED=true` is an operator acknowledgement only and does not technically block writes; Atlas M10+ snapshots/PITR remain the recommended strategy for live production backups.
- **Application code & database state:** Untouched.
