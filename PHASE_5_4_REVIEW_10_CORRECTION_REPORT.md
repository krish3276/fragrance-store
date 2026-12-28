# Phase 5.4 — Review 10 Correction Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Date:** 2026-12-24  
**Scope:** Documentation-only corrections to `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md` addressing all Review 10 findings.

---

## 1. Findings & Exact Corrections Applied

### Finding 1 (Critical) — Concurrent Restore Heartbeat
- **Previous Gap:** `Send-RestoreLeaseHeartbeat` existed only as a manual helper, risking false `abandoned` transitions if `mongorestore` or verification exceeded 15 minutes.
- **Correction:** Implemented `Start-RestoreHeartbeatJob` / `Stop-RestoreHeartbeatJob` using `Start-ThreadJob` (`5m` interval, `<= 5s` cancellation check) updating `lastHeartbeatAtUtc` only while `state` is `active` or `verifying`, cleanly stopped in `finally`, and documented the 120-minute maximum active-work limit.

### Finding 2 (Critical) — Outer `try/finally` Around Entire Restore Workflow
- **Previous Gap:** S3 downloads, signature verification, and manifest validation ran outside the main `try/finally`, risking leftover sensitive files on early failure.
- **Correction:** Moved `try { ... } finally { ... }` to wrap the entire restore workflow (before `New-SecureTempDirectory` and S3 `get-object` downloads), cleaning up `$hbHandle`, `$tmpRestoreConfig`, `$decArchive`, `$encArchive`, `$manifestPath`, `$manifestSigPath`, and `$workDir` unconditionally while attempting DB cleanup only when `$leaseCreated -and -not $restoreSucceeded`.

### Finding 3 (Critical) — Strict Temporary Database Identity Before Deletion
- **Previous Gap:** `Invoke-GuardedTempDbDrop` checked host and lease state but did not enforce the strict temporary DB naming pattern or lease origin metadata.
- **Correction:** Enforced `^aurelia_restore_verify_\d{8}T\d{6}Z_[0-9a-f]{6}$` in `Assert-IsolatedRestoreTarget`, stored `targetHost` on lease creation, and validated `dbName`, `targetHost`, and `backupId` format inside `Invoke-GuardedTempDbDrop`'s atomic `deleting` claim before `dropDatabase()`. Separated cluster-only validation into `Assert-IsolatedRestoreClusterHost` for the reaper.

### Finding 4 (High) — Atomic Stale-Lease Transitions
- **Previous Gap:** The reaper queried stale leases first and transitioned them in a separate call, creating a race window with concurrent heartbeats.
- **Correction:** Replaced the two-step query/transition in `Invoke-RestoreLeaseReaper` with an atomic `findOneAndUpdate` loop containing `lastHeartbeatAtUtc < hbCutoff` and `createdAtUtc < maxCutoff` directly in the update filter.

### Finding 5 — S3 Versioning Cleanup Policy
- **Previous Gap:** `delete-object` behavior on versioned S3 buckets was not documented.
- **Correction:** Documented that unverified S3 bucket versioning (`<PLACEHOLDER:S3_BUCKET_VERSIONING_UNVERIFIED>`) causes `delete-object` without `--version-id` to create delete markers, and updated failed-backup cleanup to reconcile `list-object-versions --prefix "backups/$backupId/"` and delete matching `Versions` and `DeleteMarkers` by `--version-id`.

---

## 2. Remaining Limitations & Constraints

- All hostnames, cluster IDs, KMS ARNs, key IDs, and SHA-256 fingerprints remain `<PLACEHOLDER:...>` values until production and restore-test infrastructure are provisioned.
- No `mongodump`, `mongorestore`, `dropDatabase()`, S3, or Atlas commands were executed; the PowerShell runbook scripts are documented procedures that have not been executed against live cloud infrastructure.
- No application code, database records, `.gitignore`, or Git commits were modified.
