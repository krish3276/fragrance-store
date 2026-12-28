# Phase 5.4 — Review 14 Correction Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Target Document:** `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md`  
**Date:** 2026-12-28

> [!NOTE]
> Phase 5.4 is **not** declared approved here. Independent review of the updated runbook is required before closure.

---

## 1. Summary of Review 14 Corrections

1. **Finding 1 — Reaper Regex Escaping (`Invoke-RestoreLeaseReaper`, Section 4):**
   - Eliminated inline PowerShell-to-JS double-escaping by passing `$LEASE_ID_REGEX`, `$TEMP_DB_REGEX`, and `$BACKUP_ID_REGEX` via environment variables (`_AURELIA_LEASE_ID_REGEX`, `_AURELIA_TEMP_DB_REGEX`, `_AURELIA_BACKUP_ID_REGEX`, cleared in `finally`).
   - Updated MongoDB `findOneAndUpdate` to reference `process.env._AURELIA_LEASE_ID_REGEX`, `process.env._AURELIA_TEMP_DB_REGEX`, and `process.env._AURELIA_BACKUP_ID_REGEX`.
   - Captured the actual JS string and env var values passed to mocked `mongosh` and verified valid/malformed IDs (including literal `'d'`) in Node `RegExp(...)`.

2. **Finding 2 — Multipart Checksum Verification (`Invoke-VerifiedS3Upload`, Section 3):**
   - Removed the whole-file SHA-256 fallback (`or $head.ChecksumSHA256 -eq $wholeFileShaB64`) and the unused `$wholeFileShaB64` computation.
   - `head-object --checksum-mode ENABLED` now strictly requires a non-empty `ChecksumSHA256` matching the exact S3 multipart composite checksum (`<base64(SHA256(concat(raw_part_sha256_bytes)))>-<partCount>`), failing closed otherwise.

3. **Finding 3 — Fail-Closed S3 Pagination (`Remove-IncompleteS3Backup`, Section 2):**
   - Updated `list-object-versions`, `list-objects-v2`, and `list-multipart-uploads` to throw immediately if `IsTruncated` is true and the required continuation marker/token is missing/empty or repeated (loop detection via `HashSet[string]`).
   - All enumerations complete before any abort or delete call executes (Phase D).

4. **Finding 4 — Incomplete Multipart Upload Cleanup (`Remove-IncompleteS3Backup`, Section 2):**
   - Added Phase C to enumerate incomplete multipart uploads under the exact `backups/$BackupId/` prefix via `aws s3api list-multipart-uploads` with full pagination, loop detection, prefix safety validation, non-empty `UploadId` check, and `$LASTEXITCODE` checks.
   - Phase D aborts collected incomplete uploads via `abort-multipart-upload` before deleting object versions/keys, and subsequent passes re-verify zero remaining versions, active objects, and incomplete multipart uploads.
   - Documented an S3 `AbortIncompleteMultipartUpload` lifecycle rule (`aws s3api get-bucket-lifecycle-configuration`) as defense-in-depth only, not a substitute for immediate cleanup.

5. **Finding 5 — Complete Index Verification (Sections 3 & 4):**
   - Expanded Section 3 inventory capture and Section 4 `Invoke-PostRestoreVerification` to compare `key`, `unique`, `sparse`, `expireAfterSeconds`, `partialFilterExpression`, `collation`, `weights`, `default_language`, `language_override`, `textIndexVersion`, `hidden`, and `wildcardProjection`.
   - Added detection for **unexpected/extra** indexes in addition to missing indexes and definition mismatches.
   - Documented that internal metadata fields (`v`, `ns`, `background`, `2dsphereIndexVersion`) are intentionally excluded because MongoDB may normalize or omit them across rebuilds/versions.

6. **Finding 6 — Decimal 5 TB S3 Object-Size Boundary (`Invoke-VerifiedS3Upload`, Section 3):**
   - Replaced PowerShell binary `5TB` (`5,497,558,138,880` bytes) with `$S3_MAX_OBJECT_BYTES = 5000000000000L` (`5,000,000,000,000` bytes, AWS S3 decimal maximum).
   - Verified boundary behavior at `4,999,999,999,999`, `5,000,000,000,000`, and `5,000,000,000,001` bytes, and confirmed dynamic part sizing produces `500,000,000` bytes/part (`10,000` parts `<= 5 GiB`) at the maximum.

7. **Finding 7 — Multipart Initialization Failure (`Invoke-VerifiedS3Upload`, Section 3):**
   - Wrapped `create-multipart-upload` JSON parsing in `try/catch` and validated `UploadId` is a non-empty trimmed string.
   - If `create-multipart-upload` exited `0` with malformed JSON or an empty/unusable `UploadId`, throws `CRITICAL ORPHAN MULTIPART ALERT` directing `Remove-IncompleteS3Backup` or manual `aws s3api list-multipart-uploads` + `abort-multipart-upload` recovery under that key/prefix.

---

## 2. Static & Mocked Verification Results

| Requirement | Check | Actual Result |
|---|---|---|
| Req 1 | PowerShell AST (`Parser::ParseInput`, UTF-8) | **5/5 AST OK** (0 errors) |
| Req 2 | Node `vm.Script` on all embedded `mongosh --eval` JS snippets | **14/14 VM Script OK** (0 errors) |
| Req 3–9 | Mocked harness (`verify_runbook_r14_mocks.ps1`) | **15/15 passed, 0 failed** |

### Exact Mocked Harness Output
```text
PASS: Req3: Reaper JS receives regexes via env vars and clears them in finally
PASS: Req3: Captured reaper regexes match valid IDs and reject malformed/literal-'d' IDs in JS RegExp
PASS: Req4: Multipart composite SHA256 verification succeeds
PASS: Req4: Whole-file SHA256 fallback is REJECTED for multipart upload
PASS: Req4: Missing ChecksumSHA256 fails closed
PASS: Req9: Malformed create-multipart-upload JSON raises CRITICAL ORPHAN MULTIPART ALERT
PASS: Req9: Empty UploadId from create-multipart-upload raises CRITICAL ORPHAN MULTIPART ALERT
PASS: Req5: list-object-versions missing marker fails closed with zero deletions
PASS: Req5: list-object-versions repeated marker fails closed with zero deletions
PASS: Req5: list-objects-v2 missing token fails closed with zero deletions
PASS: Req5: list-objects-v2 repeated token fails closed with zero deletions
PASS: Req5/6: Multi-page versions + incomplete multipart upload enumerated, aborted, deleted, and re-verified empty
PASS: Req6: Incomplete multipart upload outside prefix triggers safety abort without aborting
PASS: Req7: Index verification passes exact match and fails missing, extra, collation mismatch, and hidden mismatch
PASS: Req8: Decimal 5 TB boundary & dynamic sizing (500000000 bytes/part, 10000 parts <= 5 GiB)
TOTAL: passed=15 failed=0
```

---

## 3. Unexecuted Real Operations & Remaining Limitations

- **Not executed (static/mock validation only):** No real `mongodump`, `mongorestore`, `dropDatabase()`, live `mongosh` queries, AWS S3 API calls, Atlas/lifecycle provisioning, or Git commit/push were executed.
- **Live-database consistency limitation preserved:** Section 3 continues to warn that `mongosh` inventory + `mongodump --db` on an active live database is unsuitable for reliable live backups without Atlas M10+ snapshots/PITR or a write-paused maintenance window.
- **Application code & database state:** Untouched.
