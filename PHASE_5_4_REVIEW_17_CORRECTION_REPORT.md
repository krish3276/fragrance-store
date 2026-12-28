# Phase 5.4 — Review 17 Correction Report

**Project:** Aurelia — Maison de Parfum  
**Branch:** `testing/full-project-qa`  
**Target Document:** `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md`  
**Date:** 2026-12-28

> [!NOTE]
> Phase 5.4 is **not** declared approved here. Independent review of the updated runbook is required before closure.

---

## 1. Summary of Review 17 Corrections

### Finding 1 — Heartbeat-Aware Native Execution Across All Long-Running Restore Operations
- **Source lines:** `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md` lines `798–845` (`Invoke-NativeWithHeartbeat`), lines `925–1055` (`Invoke-PostRestoreVerification`), and Steps 6–8 of the authoritative restore workflow (before line `1227`).
- Added reusable `Invoke-NativeWithHeartbeat` helper:
  - Runs native executables via `System.Diagnostics.ProcessStartInfo` with asynchronous stdout/stderr draining (`ReadToEndAsync()`).
  - Polls `Assert-HeartbeatHealthyAndWithinDeadline` (120-minute deadline, `FailedCount`, unexpected job exit, 540-second heartbeat freshness) and checks per-command timeout (`$CommandTimeoutSeconds`).
  - Kills the active native process tree (`$proc.Kill($true)` / `Stop-Process -Force`) immediately on any heartbeat failure, staleness, job termination, deadline breach, or command timeout, then rethrows.
- Applied `Invoke-NativeWithHeartbeat` to:
  - `age --decrypt` (900s timeout)
  - `mongorestore --dryRun` (900s timeout)
  - empty-destination `mongosh` check (120s timeout)
  - `mongorestore` (7200s timeout, aligned with 120-minute active restore deadline)
  - `Invoke-PostRestoreVerification` (`-HeartbeatHandle $hbHandle -DeadlineUtc $restoreDeadline -CommandTimeoutSeconds 600`)
- Lease transition to `completed` occurs strictly after heartbeat-monitored `Invoke-PostRestoreVerification` succeeds and heartbeat health is re-checked.

### Finding 2 — Failure-Isolated Restore Cleanup
- **Source lines:** `PHASE_5_4_BACKUP_RESTORE_PROCEDURE.md` lines `1087` (`$restoreError`, `$cleanupErrors`) and lines `1227–1283` (`catch` / `finally`).
- Restructured restore error handling to capture the original error in `catch { $restoreError = $_ }` and run every cleanup action in its own isolated `try/catch`:
  - Clears `_AURELIA_VERIFIED_RESTORE_URI` and `_AURELIA_EXPECTED_INV`.
  - Runs `Stop-RestoreHeartbeatJob` in `try/catch` (appends failure to `$cleanupErrors` without blocking remaining cleanup).
  - Deletes every local sensitive artifact individually in per-file `try/catch` (`$tmpRestoreConfig`, `$decArchive`, `$encArchive`, `$manifestPath`, `$manifestSigPath`, `$completePath`) plus `$workDir` recursively.
  - Even if heartbeat shutdown or local cleanup fails, re-validates the isolated restore target (`$targetRevalidated = $true` gate at lines `1251–1257`), transitions `active`/`verifying` → `failed` in `try/catch`, and only runs `Invoke-GuardedTempDbDrop` if the `failed` transition succeeded.
  - Combines the original restore error and all cleanup errors separately at the end of `finally` and throws, keeping `$restoreSucceeded = $false`.

---

## 2. Static & Mocked Verification Results

| Check | Scope | Actual Result |
|---|---|---|
| PowerShell AST (`Parser::ParseInput`, UTF-8) | All 5 PowerShell code blocks | **5/5 AST OK** (0 errors) |
| Node `vm.Script` JS syntax | `13` `--eval "..."` blocks + `heartbeat JS` + `verifyJs` | **15/15 VM Script OK** (0 errors) |
| Review 17 mocked harness (`verify_runbook_r17_mocks.ps1`) | Findings 1 & 2 (all required scenarios) | **15/15 passed, 0 failed** |

### Exact Review 17 Mocked Harness Output
```text
PASS: Static: heartbeat JS passes Node vm.Script
PASS: Static: verifyJs passes Node vm.Script
PASS: F1: Successful heartbeat-monitored native execution completes and captures StdOut
PASS: F1: Hung verification process hits command timeout and fails closed
PASS: F1: Heartbeat failure during verification fails closed
PASS: F1: Heartbeat job termination during verification fails closed
PASS: F1: Post-restore verification, age decrypt, mongorestore --dryRun, empty-DB check, and mongorestore all use Invoke-NativeWithHeartbeat
PASS: F1: Lease transition to 'completed' only executes after heartbeat-monitored Invoke-PostRestoreVerification succeeds
PASS: F2: All local cleanup succeeds, lease marked failed, DB dropped, original error preserved
PASS: F2: One locked file fails -> remaining files deleted, lease & DB cleanup still attempted
PASS: F2: Multiple locked files fail -> remaining files deleted, both failures reported, DB cleanup still attempted
PASS: F2: Heartbeat shutdown fails -> local, lease & DB cleanup still attempted
PASS: F2: Lease transition fails -> local cleanup completes, guarded drop NOT bypassed
PASS: F2: Temp DB drop fails -> original restore error & drop error preserved
PASS: F2: Combined failures -> original restore error and every cleanup error preserved
TOTAL: passed=15 failed=0
```

---

## 3. Unexecuted Real Operations & Limitations

- **Runtime note:** The runbook targets PowerShell 7.4+ (`pwsh`), where `ProcessStartInfo.ArgumentList` is supported. The mocked test harness ran on Windows PowerShell 5.1 and substituted `ProcessStartInfo.Arguments` to test `Invoke-NativeWithHeartbeat` execution, timeout, and termination.
- **Not executed (static/mock validation only):** No real `mongodump`, `mongorestore`, `dropDatabase()`, live `mongosh` queries, AWS S3 API calls, Atlas/scheduler provisioning, or Git commit/push were run.
- **Application code & database state:** Untouched.
