# Phase 5.4 — Review 12 Correction Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Date:** 2026-12-24  
**Scope:** Targeted corrections to `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md` addressing all 6 Review 12 findings, plus static and mocked validation.

---

## 1. Findings Addressed & Exact Corrections

### Finding 1 — S3 Cleanup (`Remove-IncompleteS3Backup`, Section 2)
- **Correction:** Refactored `Remove-IncompleteS3Backup` into three explicit phases per pass (up to 3 passes):
  1. Complete `list-object-versions` pagination (`NextKeyMarker` + `NextVersionIdMarker`) under `backups/$BackupId/` and collect all `Versions` and `DeleteMarkers` before deleting anything.
  2. Separately complete `list-objects-v2` pagination (`NextContinuationToken`) to collect any active keys not covered by versioned listing.
  3. Delete all collected targets after enumeration completes, explicitly passing `--version-id "null"` when `VersionId` is `"null"` (suspended-versioning buckets) and omitting `--version-id` for unversioned active keys, checking `$LASTEXITCODE` after every `aws` call and re-listing to verify zero remaining objects/versions/delete markers.

### Finding 2 — Complete Lease Identity Validation (`leaseId`, Section 4)
- **Correction:** Generated a unique 32-hex `leaseId` (`$LEASE_ID_REGEX`) per restore attempt, created unique indexes on `leaseId` and `dbName` in `aurelia_restore_control.restore_leases`, stored `leaseId`, `dbName`, `targetHost`, and `backupId` on every lease, and required exact `leaseId` + `dbName` + `targetHost` + `backupId` matching in `Invoke-LeaseTransition`, `Start-RestoreHeartbeatJob`, `Invoke-GuardedTempDbDrop`, and `Invoke-RestoreLeaseReaper` (never falling back to broader queries).

### Finding 3 — Continuous Heartbeat Monitoring & Native Process Termination (Section 4)
- **Correction:** Updated `Start-RestoreHeartbeatJob` to break and record `FailedCount` on `NONE` or non-zero `mongosh` exit, and added `Assert-HeartbeatHealthyAndWithinDeadline` + `Wait-ProcessWithHeartbeat` to poll `HeartbeatHandle.Job.State` (`Failed`/`Stopped`/`Completed`), `FailedCount`, and the `120-minute` `$restoreDeadline` every 5 seconds while `mongorestore` runs (`Start-Process -PassThru`), terminating `mongorestore` via `Stop-Process -Force` and failing closed on heartbeat loss. Documented the limitation that terminating a native `mongorestore` mid-write may leave partial collections that `finally` → `Invoke-GuardedTempDbDrop` cleans up.

### Finding 4 — Actual Post-Restore Verification & Signed Inventory (Sections 3 & 4)
- **Correction:** Captured read-only source `inventory` (collection names, `countDocuments({})`, and `getIndexes()`) inside the signed backup manifest, and implemented `Invoke-PostRestoreVerification` to verify:
  1. Restored DB exists in `listDatabases`.
  2. All expected collections exist.
  3. Non-empty source collections are non-empty after restore (`countDocuments({}) > 0`).
  4. All expected indexes exist by name.
  5. Sample `orders.user` → `users._id` and `products.category` → `categories._id` references and required fields (`orderNumber`, `user`) resolve cleanly.
  - Only transitions `verifying` → `completed` when `Invoke-PostRestoreVerification` returns zero failures; otherwise fails and triggers `failed` + guarded cleanup.

### Finding 5 — Large Backup Files: Streaming SHA-256 & S3 Multipart Upload (Sections 2 & 3)
- **Correction:** Replaced `System.IO.File::ReadAllBytes()` with `Get-StreamSha256Base64` (`System.IO.File::OpenRead` + `SHA256.Create().ComputeHash(Stream)`). Updated `Invoke-VerifiedS3Upload` to use `put-object` for files `<= 100 MB` and S3 Multipart Upload (`create-multipart-upload` with `aws:kms` + `SHA256`, 64 MB `upload-part` with per-part checksums, `complete-multipart-upload`, `head-object` verification, and `abort-multipart-upload` on failure) for archives `> 100 MB` up to S3's 5 TB object limit, keeping `$backupId.COMPLETE.json` as the final upload.

---

## 2. Validation Performed & Actual Results

| Validation Type | Scope | Command / Method | Exact Result |
|---|---|---|---|
| **Static PowerShell AST** | All 5 PowerShell code blocks in `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md` | `[System.Management.Automation.Language.Parser]::ParseInput(...)` (UTF-8) | **5/5 blocks parsed, 0 syntax errors** |
| **Embedded MongoDB JS** | All 13 `mongosh --eval` JavaScript snippets | Extracted `--eval` strings and parsed via Node `new vm.Script(code)` | **13/13 snippets valid, 0 syntax errors** |
| **Mocked Workflow Harness** | S3 pagination, `VersionId="null"` & DeleteMarkers, duplicate/missing lease rejection, heartbeat fail-closed, post-restore verification failure, reaper `active`/`deleting` handling, secure temp dir ACL & cleanup | Executed in-memory mock harness (`scratch/verify_runbook_mocks.ps1`) overriding `aws` & `mongosh` | **6/6 test groups passed** (`0` failures) |

---

## 3. Tests Not Performed & Remaining Limitations

- **Not Executed (Deliberately Excluded):** No real `mongodump`, `mongorestore`, `mongosh` network connections, `dropDatabase()`, `age`, `ssh-keygen`, `aws s3api`, Atlas cluster operations, or scheduled Task Scheduler/CI reaper runs were executed.
- **Limitations:**
  - Multipart upload (`create-multipart-upload` / `upload-part` / `abort-multipart-upload`) was statically AST-checked and reviewed, not executed against a live AWS S3 endpoint.
  - All hostnames, cluster IDs, KMS ARNs, key IDs, and `allowed_signers` fingerprints remain `<PLACEHOLDER:...>` values.
- **Explicit Confirmation:** No application code, Mongoose models, production indexes, production env vars, real backups, restores, database deletions, Atlas settings, S3 objects, or Git commits/pushes were performed.
