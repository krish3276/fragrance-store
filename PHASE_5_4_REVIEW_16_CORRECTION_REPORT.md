# Phase 5.4 — Review 16 Correction Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Target Document:** `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md`  
**Date:** 2026-12-28

> [!NOTE]
> Phase 5.4 is **not** declared approved here. Independent review of the updated runbook is required before closure.

---

## 1. Summary of Review 16 Corrections

1. **Finding 1 — Critical: Guaranteed Local Sensitive-File Cleanup (Section 3):**
   - Restructured backup error/cleanup handling to capture the original error in `catch { $backupError = $_ }` and run cleanup inside a nested `try { ... } finally { ... }` without calling `Write-Error` under `$ErrorActionPreference = "Stop"`.
   - S3 cleanup failures (`Remove-IncompleteS3Backup`) are recorded in `$cleanupErrors` without preventing local cleanup.
   - Local cleanup processes every sensitive artifact individually inside per-file `try/catch` (`$tmpMongoConfig`, `$plainArchive`, `$encArchive`, `$manifestPath`, `$manifestSigPath`, `$completePath`, `"$workDir\part.tmp"`, `"$workDir\multipart-complete.json"`, and `$workDir` recursively) so one deletion failure never skips the remaining files.
   - After all cleanup steps finish, any original backup failure and all S3/local cleanup failures are combined and thrown separately, keeping `$backupSucceeded = $false`.

2. **Finding 2 — High: Preserve Compound-Index Key Order (`Invoke-PostRestoreVerification`, Section 4):**
   - Removed `ix.key` from recursive `canonicalize()` so MongoDB index key fields are no longer alphabetically sorted.
   - Compared `keyOrdered: Object.entries(ix.key || {})` as an ordered array of `[fieldName, direction]` pairs, while keeping recursive `canonicalize()` for order-insensitive option objects (`collation`, `partialFilterExpression`, `weights`, `wildcardProjection`).
   - Preserved checks for `unique`, `sparse`, `expireAfterSeconds`, `partialFilterExpression`, `collation`, `weights`, `default_language`, `language_override`, `textIndexVersion`, `hidden`, and `wildcardProjection`.
   - Internal metadata fields (`v`, `ns`, `background`, `2dsphereIndexVersion`) remain explicitly documented as excluded.

3. **Finding 3 — High: Heartbeat Freshness & Hung-Operation Protection (Section 4):**
   - Added `LastSuccessfulHeartbeatUtc` and `ActiveChildPid` to the synchronized state hashtable in `Start-RestoreHeartbeatJob`; `LastSuccessfulHeartbeatUtc` is updated **only** after `mongosh` exits `0` and outputs `OK`.
   - Replaced bare `& mongosh` invocation with `System.Diagnostics.Process` and a strict 60-second command timeout (`$CommandTimeoutSeconds = 60`), killing hung heartbeat child processes (`$proc.Kill($true)` / `Stop-Process -Force`) and marking `FailedCount += 1`.
   - Updated `Stop-RestoreHeartbeatJob` to terminate any active heartbeat child process (`ActiveChildPid`) before waiting on the job.
   - Updated `Assert-HeartbeatHealthyAndWithinDeadline` to enforce a strict 540-second (9-minute) maximum heartbeat age (accommodating the 5-minute interval + 60-second timeout while staying strictly below the 15-minute reaper threshold) alongside the 120-minute maximum active restore deadline.
   - `Wait-ProcessWithHeartbeat` terminates the main restore process immediately on any heartbeat failure, staleness, timeout, unexpected job exit, or deadline violation.

---

## 2. Static, Mocked & Regression Verification Results

| Check | Scope | Actual Result |
|---|---|---|
| PowerShell AST (`Parser::ParseInput`, UTF-8) | All 5 PowerShell code blocks | **5/5 AST OK** (0 errors) |
| Node `vm.Script` JS syntax | All 15 `--eval "..."` blocks + 1 heartbeat `$js = "..."` block | **16/16 VM Script OK** (0 errors) |
| Review 16 mocked harness (`verify_runbook_r16_mocks.ps1`) | Findings 1–3 (nested cleanup, compound-index key order, heartbeat freshness/timeout/kill/deadline) | **15/15 passed, 0 failed** |
| Review 15 regression harness (`verify_runbook_r15_mocks.ps1`) | Review 15 Findings 1–5 | **16/16 passed, 0 failed** |

### Exact Review 16 Mocked Harness Output
```text
PASS: Static: Start-RestoreHeartbeatJob embedded JS passes Node vm.Script
PASS: F1: S3 cleanup succeeds -> local files cleaned & original error preserved
PASS: F1: S3 cleanup fails -> local files still cleaned & both errors reported
PASS: F1: S3 cleanup throws terminating error -> local files still cleaned & reported
PASS: F1: One locked local file fails -> remaining local files still deleted & failure reported
PASS: F1: Both S3 and local cleanup fail -> all steps attempted & all 3 errors preserved
PASS: F2: Identical compound index & reordered options pass; reversed key order, diff direction, and diff option fail
PASS: F3: Fresh heartbeat (2m old) passes health check
PASS: F3: Stale heartbeat (10m old > 9m limit) fails closed
PASS: F3: Heartbeat command failure fails closed
PASS: F3: Unexpected heartbeat job exit fails closed
PASS: F3: 120-minute deadline remains enforced
PASS: F3: Wait-ProcessWithHeartbeat terminates main restore process after heartbeat failure
PASS: F3: Hung heartbeat child process times out and is killed
PASS: F3: Reaper retains 15m heartbeat / 120m max-age thresholds (compatible with 9m client freshness cap)
TOTAL: passed=15 failed=0
```

---

## 3. Unexecuted Real Operations & Limitations

- **Runtime note:** The runbook targets PowerShell 7.4+ (`pwsh`), where `ProcessStartInfo.ArgumentList` is supported. Mocked tests ran on Windows PowerShell 5.1; the hung-child timeout test used `ProcessStartInfo.Arguments` to exercise the same `WaitForExit` + kill path.
- **Not executed (static/mock validation only):** No real `mongodump`, `mongorestore`, `dropDatabase()`, live `mongosh` queries, AWS S3 API calls, Atlas/scheduler provisioning, or Git commit/push were run.
- **Application code & database state:** Untouched.
