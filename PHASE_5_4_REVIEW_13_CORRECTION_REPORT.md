# Phase 5.4 — Review 13 Correction Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Target Document:** `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md`  
**Date:** 2026-12-28

---

## 1. Summary of Review 13 Findings & Corrections

1. **Finding 1 — Exact Document-Count Verification (`Invoke-PostRestoreVerification`):**
   - Replaced the non-empty-only check (`expCol.documentCount > 0 && actualCount === 0`) with an exact comparison (`actualCount !== expCol.documentCount`) for every collection in the signed manifest inventory.
   - Added structured per-collection reporting (`name`, `expectedCount`, `actualCount`, `indexMatch`, `result: 'PASS' | 'FAIL'`) and fail-closed error reporting on any mismatch.
   - No silent exceptions are permitted for production verification.

2. **Finding 2 — Complete Index-Definition Verification (Sections 3 & 4):**
   - Expanded Section 3 inventory capture (`mongosh`) to record `name`, `key`, `unique`, `sparse`, `expireAfterSeconds`, and `partialFilterExpression` for every index.
   - Updated `Invoke-PostRestoreVerification` with recursive key-sorted canonicalization (`canonicalize`) and full comparison of `key`, `unique`, `sparse`, `expireAfterSeconds`, and `partialFilterExpression` instead of checking index names alone.

3. **Finding 3 — Consistent Backup & Inventory Strategy (Sections 1 & 3):**
   - Added an explicit warning in Section 3 stating that running `mongosh` inventory followed by `mongodump --db` on a **live, active** database does **not** produce a point-in-time snapshot (`--oplog` is only supported on cluster-wide `mongodump` without `--db`), making live un-paused execution **unsuitable for reliable live backups**.
   - Documented supported consistency strategies: **Atlas M10+ Cloud Backup Snapshots / PITR** for live production, **write-paused maintenance windows** for `mongosh` + `mongodump --db`, or **cluster-wide `mongodump --oplog`** (without `--db`).

4. **Finding 4 — Exact Lease Identity in the Reaper (`Invoke-RestoreLeaseReaper`):**
   - Added `Test-ValidLeaseIdentity` validating `leaseId` (`$LEASE_ID_REGEX`), `dbName` (`$TEMP_DB_REGEX`), `backupId` (`$BACKUP_ID_REGEX`), and `targetHost` (`$TRUSTED_RESTORE_TEST_ATLAS_HOST`).
   - Hardened Step 1 atomic `findOneAndUpdate` to filter on `targetHost`, `leaseId`, `dbName`, and `backupId` regexes, and return full identity JSON (`leaseId`, `dbName`, `backupId`, `targetHost`) instead of `doc.dbName` alone.
   - Added explicit alerting for malformed/mismatched stale `active`/`verifying` records and enforced strict identity validation + rejection on stuck `deleting` (Step 2) and expired `completed`/`failed`/`abandoned` (Step 3) records.

5. **Finding 5 — Multipart Checksum Verification (`Invoke-VerifiedS3Upload`):**
   - Computed the S3 composite SHA-256 checksum from raw 32-byte per-part SHA-256 digests (`<base64(SHA256(part1_raw || ... || partN_raw))>-<partCount>`) via `IncrementalHash`.
   - Passed `--checksum-mode ENABLED` on `head-object` after `complete-multipart-upload` and enforced fail-closed verification of `ChecksumSHA256` (composite or whole-file), `ServerSideEncryption = "aws:kms"`, `SSEKMSKeyId`, and `ContentLength`.
   - Ensured `abort-multipart-upload` runs in `finally` whenever `$uploadId` was created and `$mpSucceeded` is `$false`, including setup failures after `create-multipart-upload`.

6. **Finding 6 — Correct Multipart Sizing & Reading (`Invoke-VerifiedS3Upload`):**
   - Added S3 `5 TB` object size guard and dynamic part sizing (`[Math]::Max(64MB, [Math]::Ceiling($localBytes / 10000.0))`) clamped to S3's `[5 MiB .. 5 GiB]` part bounds and `10,000`-part limit.
   - Replaced single `FileStream.Read()` calls with a short-read-safe loop (`$totalRead -lt $partSizeBytes`) until the part buffer is full or EOF, and validated part numbers (`1..10000`) and non-empty `ETag`s.

---

## 2. Static & Mocked Verification Results

| Check | Scope | Result |
|---|---|---|
| PowerShell AST Parser (`Parser::ParseInput`, UTF-8) | All 5 PowerShell code blocks in `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md` | **5/5 AST OK** (0 errors) |
| Node `vm.Script` JS Syntax Check | All 14 embedded `mongosh --eval` JS snippets | **14/14 VM Script OK** (0 errors) |
| Mocked Verification Harness (`verify_runbook_r13_mocks.ps1`) | Exact count mismatch/match, full index def mismatch/match (`key`/`unique`/`sparse`/`TTL`/`partialFilterExpression`), reaper identity & malformed-record rejection, multipart composite SHA-256, missing/bad checksum fail-closed + abort cleanup, dynamic 2 TiB part sizing | **10/10 passed, 0 failed** |

---

## 3. Unexecuted Real Operations & Remaining Limitations

- **No real infrastructure operations were executed:** `mongodump`, `mongorestore`, `mongosh` against live Atlas/local MongoDB, `dropDatabase()`, AWS S3 CLI calls, Atlas backup/scheduler provisioning, and Git commit/push were **not** run.
- **Live-database consistency limitation:** As documented in Section 3, `mongosh` inventory + `mongodump --db` remains unsuitable for live, un-paused production writes; reliable live backups require Atlas M10+ snapshots/PITR or a write-paused maintenance window.
- **Application code & database state:** Untouched.
