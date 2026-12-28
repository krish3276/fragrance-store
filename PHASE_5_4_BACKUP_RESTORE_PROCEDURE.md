# Phase 5.4 — Backup & Restore Procedure

**Project:** Aurelia — Maison de Parfum  
**Target Platform:** MongoDB Atlas (Production) + MongoDB Database Tools (`mongodump` / `mongorestore`) + `mongosh` + `age` + OpenSSH Signing (`ssh-keygen -Y`) + AWS S3 (`aws s3api`)  
**Required Shell:** PowerShell 7.4+ (`pwsh`) with `ThreadJob` module on hardened admin workstation  
**Date:** 2026-12-24

---

## Correction Summary (Review 17)

- **Finding 1 (Heartbeat-Aware Execution Across All Long-Running Restore Operations, Section 4):** Added reusable `Invoke-NativeWithHeartbeat` (with asynchronous stdout/stderr capture, per-command timeout, continuous `Assert-HeartbeatHealthyAndWithinDeadline` polling, and immediate process-tree kill on failure/staleness/timeout/deadline) and applied it to `age --decrypt`, `mongorestore --dryRun`, empty-DB check, `mongorestore`, and `Invoke-PostRestoreVerification`.
- **Finding 2 (Failure-Isolated Restore Cleanup, Section 4):** Restructured the restore workflow with `catch { $restoreError = $_ }` and isolated `try/catch` handling for `Stop-RestoreHeartbeatJob`, every local sensitive artifact and `workDir`, failed-restore lease transition (`active`/`verifying` → `failed`), and `Invoke-GuardedTempDbDrop`, preserving the original restore error and all cleanup errors separately.

## Correction Summary (Review 16)

- **Finding 1 (Guaranteed Local Sensitive-File Cleanup, Section 3):** Restructured backup error/cleanup handling with nested `try/finally` (no `Write-Error` inside `finally` under `$ErrorActionPreference = "Stop"`), per-file `try/catch` deletion covering config, plaintext/encrypted archives, manifest, signature, completion marker, multipart temp files, and `workDir`, while preserving the original backup failure and separately reporting all S3 and local cleanup failures.
- **Finding 2 (Compound-Index Key Order, Section 4):** Replaced `canonicalize(ix.key)` in `Invoke-PostRestoreVerification` with ordered `Object.entries(ix.key || {})` comparison so compound-index field order and sort directions are strictly enforced, while keeping recursive canonicalization for order-insensitive options (`collation`, `partialFilterExpression`, `weights`, `wildcardProjection`).
- **Finding 3 (Heartbeat Freshness & Hung-Operation Protection, Section 4):** Added `LastSuccessfulHeartbeatUtc` (updated only on exit `0` + `OK`) and a 60-second `mongosh` execution timeout inside `Start-RestoreHeartbeatJob` (terminating hung heartbeat child processes), enforced a strict 540-second (9-minute) maximum heartbeat age alongside the 120-minute restore deadline in `Assert-HeartbeatHealthyAndWithinDeadline`, and killed the main restore process on any heartbeat failure/staleness/timeout.

## Correction Summary (Review 15)

- **Finding 1 (`Remove-IncompleteS3Backup`, Section 2):** Extracted `Get-S3BackupPrefixInventory` and added a final complete enumeration after pass 3 so cleanup succeeds **only** when object versions, active objects, and incomplete multipart uploads are all empty (even when pass 3 deleted the last resources), while continuing to fail closed on any error, incomplete/looping pagination, or remaining resource.
- **Finding 2 (`Invoke-PostRestoreVerification`, Section 4):** Compared the complete non-system actual collection-name set with the signed inventory collection-name set, reporting missing and unexpected collections separately and failing verification on unexpected collections.
- **Finding 3 (Authoritative Restore Workflow, Section 4):** Removed the hardcoded sample `$backupId` and required operator-supplied `AURELIA_RESTORE_BACKUP_ID`, validated as non-blank and matching `$BACKUP_ID_REGEX` before any S3 download.
- **Finding 4 (Restore Lease Retention & Cleanup, Section 4):** Set a 30-day `deletedExpireAtUtc` audit retention timestamp when transitioning to `state: 'deleted'` in `Invoke-LeaseTransition`, and added Step 4 in `Invoke-RestoreLeaseReaper` to purge only expired `deleted` records after strict identity validation (never touching `active`, `verifying`, or unresolved `deleting` leases). Documented optional partial TTL index backing.
- **Finding 5 (Backup Write-Pause Precondition, Section 3):** Required explicit operator acknowledgement `AURELIA_BACKUP_WRITES_PAUSED=true` before inventory capture, aborting if missing or not strictly `"true"`, while explicitly noting this acknowledgement does not independently prove writes are paused.

## Correction Summary (Review 14)

- **Finding 1 (`Invoke-RestoreLeaseReaper`, Section 4):** Passed `$LEASE_ID_REGEX`, `$TEMP_DB_REGEX`, and `$BACKUP_ID_REGEX` via environment variables (`_AURELIA_LEASE_ID_REGEX`, `_AURELIA_TEMP_DB_REGEX`, `_AURELIA_BACKUP_ID_REGEX`, cleared in `finally`) instead of inline PowerShell-to-JS-escaped regex strings, eliminating double-escaping ambiguity.
- **Finding 2 (`Invoke-VerifiedS3Upload`, Section 3):** Removed the whole-file SHA-256 fallback; multipart `head-object --checksum-mode ENABLED` now strictly requires the exact composite SHA-256 checksum (`<base64(SHA256(concat(raw_part_sha256_bytes)))>-<partCount>`) and fails closed if missing or mismatched.
- **Finding 3 (`Remove-IncompleteS3Backup`, Section 2):** Made `list-object-versions`, `list-objects-v2`, and `list-multipart-uploads` pagination strictly fail closed when `IsTruncated` is true with missing, empty, or repeated continuation markers (loop detection). No deletion begins until all enumerations succeed.
- **Finding 4 (`Remove-IncompleteS3Backup`, Section 2):** Added Phase C to enumerate and abort incomplete multipart uploads under the exact `backups/$BackupId/` prefix (with prefix validation, pagination loop detection, and exit-code checks) and re-verify zero remaining objects, versions, and incomplete uploads across bounded passes. Documented S3 `AbortIncompleteMultipartUpload` lifecycle policy as defense-in-depth only.
- **Finding 5 (Complete Index Verification, Sections 3 & 4):** Expanded inventory capture and `Invoke-PostRestoreVerification` to compare `collation`, `weights`, `default_language`, `language_override`, `textIndexVersion`, `hidden`, and `wildcardProjection` alongside `key`, `unique`, `sparse`, `expireAfterSeconds`, and `partialFilterExpression`; added detection of **unexpected/extra** indexes; documented excluded internal metadata (`v`, `ns`, `background`, `2dsphereIndexVersion`).
- **Finding 6 (Decimal 5 TB Boundary, Section 3):** Replaced PowerShell binary `5TB` (`5,497,558,138,880` bytes) with explicit decimal S3 max object size `$S3_MAX_OBJECT_BYTES = 5000000000000L` (`5,000,000,000,000` bytes).
- **Finding 7 (Multipart Initialization Failure, Section 3):** Validated `create-multipart-upload` JSON parsing and non-empty `UploadId`; on malformed/missing `UploadId` after exit 0, throws `CRITICAL ORPHAN MULTIPART ALERT` so `Remove-IncompleteS3Backup` and operator recovery can locate and abort any orphaned upload under `backups/$backupId/`.

## Correction Summary (Review 13)

- **Finding 1 (`Invoke-PostRestoreVerification`, Section 4):** Replaced non-empty-only check with exact per-collection `countDocuments({})` comparison against signed `inventory.collections[].documentCount`, returning structured per-collection results (`name`, `expectedCount`, `actualCount`, `result`) and failing on any mismatch.
- **Finding 2 (Complete Index Verification, Sections 3 & 4):** Expanded signed inventory to capture `name`, `key`, `unique`, `sparse`, `expireAfterSeconds`, and `partialFilterExpression`; updated `Invoke-PostRestoreVerification` to canonicalize and compare full index definitions instead of index names alone.
- **Finding 3 (Consistent Backup & Inventory Strategy, Sections 1 & 3):** Explicitly documented why `mongosh` inventory + `mongodump --db` on a live active database is **unsuitable for reliable live backups** (and why `--oplog` is unsupported with `--db`), and documented supported strategies (Atlas M10+ snapshots/PITR, maintenance-window write pause, or cluster-wide `--oplog`).
- **Finding 4 (`Invoke-RestoreLeaseReaper`, Section 4):** Hardened stale, stuck-`deleting`, and expired lease handling to validate `leaseId`, `dbName`, `backupId`, and `targetHost` on every record, include identity constraints in atomic `findOneAndUpdate`, return full lease identity, and reject/alert on malformed records.
- **Findings 5 & 6 (`Invoke-VerifiedS3Upload`, Section 3):** Added dynamic part sizing (`>= 64 MiB`, `[5 MiB .. 5 GiB]` bounds, `<= 10,000` parts, `<= 5 TiB` object limit), a short-read-safe `FileStream.Read()` loop, raw-byte composite SHA-256 calculation (`<base64(SHA256(part_raw_sha256s))>-<partCount>`), `--checksum-mode ENABLED` fail-closed verification on `head-object`, and `abort-multipart-upload` cleanup even if setup fails after `create-multipart-upload`.

## Correction Summary (Review 12)

- **Finding 1 (`Remove-IncompleteS3Backup`, Section 2):** Refactored S3 cleanup to complete full `list-object-versions` (`NextKeyMarker`/`NextVersionIdMarker`) and `list-objects-v2` (`NextContinuationToken`) enumeration **before** issuing deletions, handle `VersionId = "null"` explicitly for versioned/suspended buckets vs. unversioned `delete-object`, check `$LASTEXITCODE` after every command, and re-list up to 3 bounded passes.
- **Finding 2 (`leaseId` & Identity Validation, Section 4):** Added a unique 32-hex `leaseId` per restore attempt, stored `leaseId`, `dbName`, `targetHost`, and `backupId` on every lease, and required exact `leaseId` + identity matching in every heartbeat, transition, deletion claim, and reaper update (never falling back to broader queries).
- **Finding 3 (Continuous Heartbeat Monitoring & Native Process Termination, Section 4):** Added `Wait-ProcessWithHeartbeat` to monitor `Start-ThreadJob` state (`Failed`/`Stopped`/`Completed`), `FailedCount`, and the `120-minute` deadline every 5 seconds during `mongorestore` (terminating the native process and failing closed on heartbeat loss, while documenting the partial-DB limitation).
- **Finding 4 (Actual Post-Restore Verification & Signed Inventory, Sections 3 & 4):** Added `inventory` (collections, document counts, and index definitions) inside the signed backup manifest and implemented `Invoke-PostRestoreVerification` to validate DB existence, collections, counts, indexes, required fields, and sample foreign-key references before `verifying` → `completed`.
- **Finding 5 (Streaming SHA-256 & S3 Multipart Upload, Sections 2 & 3):** Replaced `ReadAllBytes()` with bounded-memory streaming SHA-256 (`Get-StreamSha256Base64`) and implemented `Invoke-VerifiedS3Upload` with `100 MB` multipart threshold (`create-multipart-upload`, 64 MB `upload-part` with per-part SHA-256, `complete-multipart-upload`, `abort-multipart-upload` on failure, and `head-object` verification).

---

## 1. Current State, Atlas Tiers & Proposed Targets

- **Current Verified Backup State:** **No backups, restores, or schedulers have been executed or verified against real infrastructure.** `mongodump`/`mongorestore` are not installed locally, and Atlas / S3 settings have not been inspected.
- **Current Official MongoDB Atlas Tier Capabilities:**
  - **M0 (Free Tier):** No automated backups or Cloud Backup snapshots by default; requires manual logical backups via `mongodump` / `mongorestore`.
  - **Flex Clusters:** Automated daily snapshots (typically 8-day retention) via Atlas UI; no Continuous Cloud Backup / PITR.
  - **M10+ (Dedicated Clusters — Paid Tier + Configuration Required):** Automated Cloud Backup snapshots, optional Continuous Cloud Backup / PITR (oplog-based timestamp recovery), Backup Compliance Policies, and Multi-Region Distribution.
- **Proposed Targets vs. Verified Capabilities:**
  - **Verified RPO / RTO today:** **None (unverified / manual only).**
  - **Proposed RPO (Target):** `<= 24 hours` (daily snapshots) or `<= 5 minutes` (M10+ PITR).
  - **Proposed RTO (Target):** `<= 60 minutes` once a verified pipeline is provisioned.
  - **Proposed Restore-Test Retention Target:** `<= 24 hours` (dependent on hourly reaper execution, Atlas connectivity, and operator escalation).

---

## 2. Shared Security, Streaming Hash & S3 Cleanup Helpers (`pwsh` 7.4+)

> [!NOTE]
> Values marked `<PLACEHOLDER:...>` are **proposed configuration placeholders** to be replaced with verified infrastructure values when provisioned.

```powershell
$TRUSTED_PROD_ATLAS_HOST         = "<PLACEHOLDER:prod-cluster-host.mongodb.net>"
$TRUSTED_PROD_CLUSTER_ID         = "<PLACEHOLDER:atlas-prod-cluster-01>"
$TRUSTED_PROD_DB                 = "<PLACEHOLDER:aurelia_prod>"
$TRUSTED_RESTORE_TEST_ATLAS_HOST = "<PLACEHOLDER:restore-test-cluster-host.mongodb.net>"
$TRUSTED_BACKUP_AGE_KEY_ID       = "<PLACEHOLDER:aurelia-backup-key-2026-01>"
$TRUSTED_MANIFEST_SIGNING_KEY_ID = "<PLACEHOLDER:aurelia-manifest-sign-2026-01>"
$TRUSTED_ALLOWED_SIGNERS_SHA256  = "<PLACEHOLDER:sha256-of-trusted-allowed_signers-file>"
$BACKUP_ID_REGEX                 = '^aurelia-\d{8}-\d{6}Z-[0-9a-f]{32}$'
$TEMP_DB_REGEX                   = '^aurelia_restore_verify_\d{8}T\d{6}Z_[0-9a-f]{6}$'
$LEASE_ID_REGEX                  = '^[0-9a-f]{32}$'

function New-SecureTempDirectory {
    param([Parameter(Mandatory)][string]$Path)
    New-Item -ItemType Directory -Force -Path $Path | Out-Null
    $ownerSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    & icacls $Path /inheritance:r /grant:r "*${ownerSid}:(OI)(CI)(F)" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed to set restrictive ACL on directory '$Path'." }

    $acl = Get-Acl -Path $Path
    if (-not $acl.AreAccessRulesProtected) { throw "ACL verification failed: inheritance enabled on '$Path'." }
    foreach ($rule in $acl.Access) {
        $ruleSid = $rule.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value
        if ($ruleSid -ne $ownerSid) { throw "ACL verification failed: unexpected principal on '$Path'." }
    }
}

function Write-ProtectedMongoConfig {
    param([Parameter(Mandatory)][string]$ConfigPath, [Parameter(Mandatory)][string]$UriValue)
    $ownerSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    [System.IO.File]::WriteAllText($ConfigPath, "uri: `"$UriValue`"`n", [System.Text.UTF8Encoding]::new($false))
    & icacls $ConfigPath /inheritance:r /grant:r "*${ownerSid}:(R,W)" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed to restrict ACL on '$ConfigPath'." }

    $acl = Get-Acl -Path $ConfigPath
    if (-not $acl.AreAccessRulesProtected -or $acl.Access.Count -ne 1) {
        throw "File ACL verification failed on '$ConfigPath'."
    }
    $ruleSid = $acl.Access[0].IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value
    if ($ruleSid -ne $ownerSid) { throw "File ACL verification failed: unexpected principal on '$ConfigPath'." }
}

function Get-StreamSha256Base64 {
    param([Parameter(Mandatory)][string]$FilePath)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $fs = [System.IO.File]::OpenRead($FilePath)
    try {
        $hashBytes = $sha.ComputeHash($fs)
        return [Convert]::ToBase64String($hashBytes)
    } finally {
        $fs.Dispose()
        $sha.Dispose()
    }
}

function Remove-IncompleteS3Backup {
    param(
        [Parameter(Mandatory)][string]$Bucket,
        [Parameter(Mandatory)][string]$BackupId
    )
    if ($BackupId -notmatch $BACKUP_ID_REGEX) { throw "Refusing S3 cleanup: invalid BackupId '$BackupId'." }
    $prefix = "backups/$BackupId/"
    $maxPasses = 3

    function Get-S3BackupPrefixInventory {
        # Phase A: Complete list-object-versions pagination BEFORE deleting any object
        $versionTargets = [System.Collections.Generic.List[hashtable]]::new()
        $seenTargets = [System.Collections.Generic.HashSet[string]]::new()
        $seenVerCursors = [System.Collections.Generic.HashSet[string]]::new()
        $keyMarker = $null
        $verMarker = $null
        do {
            $args = @("s3api", "list-object-versions", "--bucket", $Bucket, "--prefix", $prefix)
            if ($keyMarker) { $args += @("--key-marker", $keyMarker) }
            if ($verMarker) { $args += @("--version-id-marker", $verMarker) }
            $verJson = & aws @args
            if ($LASTEXITCODE -ne 0) {
                throw "CRITICAL ORPHAN RECONCILIATION FAILURE: list-object-versions failed for '$prefix' (exit $LASTEXITCODE)."
            }
            $verData = $verJson | ConvertFrom-Json
            foreach ($item in @($verData.Versions) + @($verData.DeleteMarkers)) {
                if ($null -eq $item -or -not $item.Key) { continue }
                if ($item.Key -notlike "$prefix*") { throw "Safety abort: key '$($item.Key)' outside '$prefix'." }
                $vid = if ($null -ne $item.VersionId -and $item.VersionId -ne "") { [string]$item.VersionId } else { "" }
                $dedupKey = "$($item.Key)|$vid"
                if ($seenTargets.Add($dedupKey)) {
                    $versionTargets.Add(@{ Key = [string]$item.Key; VersionId = $vid })
                }
            }
            if ($verData.IsTruncated -eq $true) {
                $nextKey = if ($verData.NextKeyMarker) { [string]$verData.NextKeyMarker } else { "" }
                $nextVer = if ($verData.NextVersionIdMarker) { [string]$verData.NextVersionIdMarker } else { "" }
                if (-not $nextKey -and -not $nextVer) {
                    throw "CRITICAL ORPHAN RECONCILIATION FAILURE: list-object-versions truncated without next marker for '$prefix'."
                }
                $cursorSig = "$nextKey|$nextVer"
                if (-not $seenVerCursors.Add($cursorSig)) {
                    throw "CRITICAL ORPHAN RECONCILIATION FAILURE: list-object-versions pagination loop detected at '$cursorSig' for '$prefix'."
                }
                $keyMarker = if ($nextKey) { $nextKey } else { $null }
                $verMarker = if ($nextVer) { $nextVer } else { $null }
            } else {
                $keyMarker = $null
                $verMarker = $null
            }
        } while ($keyMarker -or $verMarker)

        # Phase B: Separately enumerate active keys via list-objects-v2 BEFORE deleting
        $activeTargets = [System.Collections.Generic.List[string]]::new()
        $seenV2Tokens = [System.Collections.Generic.HashSet[string]]::new()
        $contToken = $null
        do {
            $v2Args = @("s3api", "list-objects-v2", "--bucket", $Bucket, "--prefix", $prefix)
            if ($contToken) { $v2Args += @("--continuation-token", $contToken) }
            $v2Json = & aws @v2Args
            if ($LASTEXITCODE -ne 0) {
                throw "CRITICAL ORPHAN RECONCILIATION FAILURE: list-objects-v2 failed for '$prefix' (exit $LASTEXITCODE)."
            }
            $v2Data = $v2Json | ConvertFrom-Json
            foreach ($obj in @($v2Data.Contents)) {
                if ($null -eq $obj -or -not $obj.Key) { continue }
                if ($obj.Key -notlike "$prefix*") { throw "Safety abort: key '$($obj.Key)' outside '$prefix'." }
                $activeTargets.Add([string]$obj.Key)
            }
            if ($v2Data.IsTruncated -eq $true) {
                $nextTok = if ($v2Data.NextContinuationToken) { [string]$v2Data.NextContinuationToken } else { "" }
                if (-not $nextTok) {
                    throw "CRITICAL ORPHAN RECONCILIATION FAILURE: list-objects-v2 truncated without NextContinuationToken for '$prefix'."
                }
                if (-not $seenV2Tokens.Add($nextTok)) {
                    throw "CRITICAL ORPHAN RECONCILIATION FAILURE: list-objects-v2 pagination loop detected for '$prefix'."
                }
                $contToken = $nextTok
            } else {
                $contToken = $null
            }
        } while ($contToken)

        # Phase C: Enumerate incomplete multipart uploads under exact prefix BEFORE deleting/aborting
        $mpTargets = [System.Collections.Generic.List[hashtable]]::new()
        $seenMpCursors = [System.Collections.Generic.HashSet[string]]::new()
        $mpKeyMarker = $null
        $mpIdMarker = $null
        do {
            $mpArgs = @("s3api", "list-multipart-uploads", "--bucket", $Bucket, "--prefix", $prefix)
            if ($mpKeyMarker) { $mpArgs += @("--key-marker", $mpKeyMarker) }
            if ($mpIdMarker) { $mpArgs += @("--upload-id-marker", $mpIdMarker) }
            $mpJson = & aws @mpArgs
            if ($LASTEXITCODE -ne 0) {
                throw "CRITICAL ORPHAN RECONCILIATION FAILURE: list-multipart-uploads failed for '$prefix' (exit $LASTEXITCODE)."
            }
            $mpData = $mpJson | ConvertFrom-Json
            foreach ($u in @($mpData.Uploads)) {
                if ($null -eq $u -or -not $u.Key) { continue }
                if ($u.Key -notlike "$prefix*") { throw "Safety abort: multipart upload key '$($u.Key)' outside '$prefix'." }
                if (-not $u.UploadId) { throw "CRITICAL ORPHAN RECONCILIATION FAILURE: incomplete multipart upload missing UploadId for '$($u.Key)'." }
                $mpTargets.Add(@{ Key = [string]$u.Key; UploadId = [string]$u.UploadId })
            }
            if ($mpData.IsTruncated -eq $true) {
                $nextMpKey = if ($mpData.NextKeyMarker) { [string]$mpData.NextKeyMarker } else { "" }
                $nextMpId = if ($mpData.NextUploadIdMarker) { [string]$mpData.NextUploadIdMarker } else { "" }
                if (-not $nextMpKey -and -not $nextMpId) {
                    throw "CRITICAL ORPHAN RECONCILIATION FAILURE: list-multipart-uploads truncated without next marker for '$prefix'."
                }
                $mpCursorSig = "$nextMpKey|$nextMpId"
                if (-not $seenMpCursors.Add($mpCursorSig)) {
                    throw "CRITICAL ORPHAN RECONCILIATION FAILURE: list-multipart-uploads pagination loop detected at '$mpCursorSig' for '$prefix'."
                }
                $mpKeyMarker = if ($nextMpKey) { $nextMpKey } else { $null }
                $mpIdMarker = if ($nextMpId) { $nextMpId } else { $null }
            } else {
                $mpKeyMarker = $null
                $mpIdMarker = $null
            }
        } while ($mpKeyMarker -or $mpIdMarker)

        return @{ VersionTargets = $versionTargets; ActiveTargets = $activeTargets; MpTargets = $mpTargets }
    }

    for ($pass = 1; $pass -le $maxPasses; $pass++) {
        $inv = Get-S3BackupPrefixInventory
        if ($inv.VersionTargets.Count -eq 0 -and $inv.ActiveTargets.Count -eq 0 -and $inv.MpTargets.Count -eq 0) { return }

        # Phase D: Abort incomplete multipart uploads, then delete collected versions & active keys
        foreach ($u in $inv.MpTargets) {
            & aws s3api abort-multipart-upload --bucket $Bucket --key $u.Key --upload-id $u.UploadId | Out-Null
            if ($LASTEXITCODE -ne 0) {
                throw "CRITICAL ORPHAN CLEANUP FAILURE: abort-multipart-upload failed for '$($u.Key)' (uploadId '$($u.UploadId)', exit $LASTEXITCODE)."
            }
        }
        foreach ($t in $inv.VersionTargets) {
            if ($t.VersionId -ne "") {
                & aws s3api delete-object --bucket $Bucket --key $t.Key --version-id $t.VersionId | Out-Null
            } else {
                & aws s3api delete-object --bucket $Bucket --key $t.Key | Out-Null
            }
            if ($LASTEXITCODE -ne 0) {
                throw "CRITICAL ORPHAN CLEANUP FAILURE: delete-object failed for '$($t.Key)' (version '$($t.VersionId)', exit $LASTEXITCODE)."
            }
        }
        foreach ($k in $inv.ActiveTargets) {
            $alreadyCovered = $inv.VersionTargets | Where-Object { $_.Key -eq $k }
            if (-not $alreadyCovered) {
                & aws s3api delete-object --bucket $Bucket --key $k | Out-Null
                if ($LASTEXITCODE -ne 0) {
                    throw "CRITICAL ORPHAN CLEANUP FAILURE: delete-object failed for active key '$k' (exit $LASTEXITCODE)."
                }
            }
        }
    }

    # Final complete verification AFTER pass $maxPasses (succeeds if pass 3 removed the last resources)
    $finalInv = Get-S3BackupPrefixInventory
    if ($finalInv.VersionTargets.Count -eq 0 -and $finalInv.ActiveTargets.Count -eq 0 -and $finalInv.MpTargets.Count -eq 0) { return }
    throw "CRITICAL ORPHAN CLEANUP FAILURE: objects/versions/multipart uploads still remain under '$prefix' after $maxPasses passes and final verification."
}
```

> [!NOTE]
> **Defense-in-Depth S3 Lifecycle Rule:** In addition to Phase C immediate abort inside `Remove-IncompleteS3Backup`, configure an S3 Lifecycle rule (`AbortIncompleteMultipartUpload`, e.g., `DaysAfterInitiation: 1`) on the backup bucket. Verify with `aws s3api get-bucket-lifecycle-configuration --bucket <bucket>`. Do not treat the lifecycle rule as a substitute for immediate cleanup.

> [!WARNING]
> **Live Database Consistency Limitation (Review 13):** Running `mongosh` inventory followed by `mongodump --db` on a **live, active** database does **not** guarantee point-in-time consistency between the inventory and the dump archive (`--oplog` is only supported on cluster-wide `mongodump` without `--db`). For reliable live production backups, use **Atlas M10+ Cloud Backup Snapshots / PITR** or pause all application writes during a **maintenance window** before running this logical backup script. Otherwise, this workflow is **unsuitable for reliable live backups** and may fail exact post-restore count verification due to concurrent writes.

---

## 3. Authoritative Backup Workflow with Streaming Upload & Signed Inventory (`pwsh` 7.4+)

```powershell
$ErrorActionPreference = "Stop"

# 1. Preflight: env vars, explicit write-pause acknowledgement, tools & semantic mongodump version
$requiredEnv = @("BACKUP_SOURCE_URI","AURELIA_BACKUP_AGE_PUBLIC_KEY","AURELIA_MANIFEST_SIGNING_KEY_FILE","AURELIA_BACKUP_S3_BUCKET","AURELIA_BACKUP_KMS_KEY_ID","AURELIA_BACKUP_WRITES_PAUSED")
foreach ($varName in $requiredEnv) {
    if (-not (Get-Item "Env:$varName" -ErrorAction SilentlyContinue).Value) {
        throw "Preflight failed: missing required environment variable '$varName'."
    }
}
# NOTE: This acknowledgement does NOT independently prove writes are paused.
# Operators MUST keep all application writes paused from inventory capture until mongodump completes.
# For live zero-downtime backups, use Atlas M10+ Cloud Backup Snapshots / PITR instead.
if ($env:AURELIA_BACKUP_WRITES_PAUSED -cne "true") {
    throw "Preflight failed: AURELIA_BACKUP_WRITES_PAUSED must be strictly 'true' before inventory capture + mongodump --db."
}
foreach ($tool in @("mongodump", "mongorestore", "mongosh", "age", "ssh-keygen", "aws")) {
    $null = Get-Command $tool -ErrorAction Stop
}
$toolsVersionLine = (& mongodump --version | Select-Object -First 1)
if ($LASTEXITCODE -ne 0 -or $toolsVersionLine -notmatch '(\d+\.\d+\.\d+)') {
    throw "Preflight failed: could not parse semantic mongodump version."
}
$toolsVersion = $Matches[1]

# 2. Verify backup source URI host against independently trusted production allowlist
$sourceHost = ([Uri]$env:BACKUP_SOURCE_URI).Host
if ($sourceHost -ne $TRUSTED_PROD_ATLAS_HOST) {
    throw "Preflight failed: source host '$sourceHost' != trusted '$TRUSTED_PROD_ATLAS_HOST'."
}
if ($env:TEST_MONGO_URI -and ([Uri]$env:TEST_MONGO_URI).Host -eq $sourceHost) {
    throw "Preflight failed: source host matches TEST_MONGO_URI."
}
if ($TRUSTED_PROD_DB -in @("test", "perfume_store_test")) {
    throw "Preflight failed: refusing dev/E2E database '$TRUSTED_PROD_DB'."
}

$utcNow          = (Get-Date).ToUniversalTime()
$backupGuid      = [guid]::NewGuid().ToString("N")
$backupId        = "aurelia-$($utcNow.ToString("yyyyMMdd-HHmmss'Z'"))-$backupGuid"
$createdAtUtc    = $utcNow.ToString("yyyy-MM-ddTHH:mm:ss'Z'")
$workDir         = "C:\secure-temp-backups\$backupId"

$tmpMongoConfig  = "$workDir\mongodump.config.yaml"
$plainArchive    = "$workDir\$backupId.archive.gz"
$encArchive      = "$plainArchive.age"
$manifestPath    = "$workDir\$backupId.manifest.json"
$manifestSigPath = "$manifestPath.sig"
$completePath    = "$workDir\$backupId.COMPLETE.json"
$uploadAttempted = $false
$backupSucceeded = $false
$backupError     = $null
$cleanupErrors   = [System.Collections.Generic.List[string]]::new()

try {
    New-SecureTempDirectory -Path $workDir
    Write-ProtectedMongoConfig -ConfigPath $tmpMongoConfig -UriValue $env:BACKUP_SOURCE_URI

    # 3. Capture source collection + full index inventory (read-only; requires write-paused maintenance window for exact consistency)
    $env:_AURELIA_VERIFIED_SRC_URI = $env:BACKUP_SOURCE_URI
    $invJson = & mongosh --nodb --quiet --eval "
      const conn = connect(process.env._AURELIA_VERIFIED_SRC_URI);
      const srcDb = conn.getSiblingDB('$TRUSTED_PROD_DB');
      const names = srcDb.getCollectionNames().filter(n => !n.startsWith('system.')).sort();
      const cols = names.map(name => ({
        name,
        documentCount: srcDb.getCollection(name).countDocuments({}),
        indexes: srcDb.getCollection(name).getIndexes().map(ix => ({
          name: ix.name,
          key: ix.key,
          unique: Boolean(ix.unique),
          sparse: Boolean(ix.sparse),
          expireAfterSeconds: ix.expireAfterSeconds ?? null,
          partialFilterExpression: ix.partialFilterExpression ?? null,
          collation: ix.collation ?? null,
          weights: ix.weights ?? null,
          default_language: ix.default_language ?? null,
          language_override: ix.language_override ?? null,
          textIndexVersion: ix.textIndexVersion ?? null,
          hidden: Boolean(ix.hidden),
          wildcardProjection: ix.wildcardProjection ?? null
        }))
        // Internal metadata fields (v, ns, background, 2dsphereIndexVersion) are intentionally excluded
        // because MongoDB may legitimately normalize or omit them across rebuilds/versions.
      }));
      print(JSON.stringify({ collections: cols }));
    "
    Remove-Item Env:_AURELIA_VERIFIED_SRC_URI -ErrorAction SilentlyContinue
    if ($LASTEXITCODE -ne 0) { throw "Failed capturing source inventory (exit $LASTEXITCODE)." }
    $inventoryObj = ($invJson | Select-Object -Last 1) | ConvertFrom-Json

    # 4. Compressed logical dump
    & mongodump --config="$tmpMongoConfig" --db="$TRUSTED_PROD_DB" --archive="$plainArchive" --gzip
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $plainArchive) -or (Get-Item $plainArchive).Length -le 0) {
        throw "mongodump failed or produced empty archive (exit $LASTEXITCODE)."
    }

    # 5. Client-side encryption
    & age -r "$env:AURELIA_BACKUP_AGE_PUBLIC_KEY" -o "$encArchive" "$plainArchive"
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $encArchive) -or (Get-Item $encArchive).Length -le 0) {
        throw "age encryption failed or produced empty archive (exit $LASTEXITCODE)."
    }

    # 6. Streaming SHA-256 checksums & signed manifest (includes inventory)
    $plainSha256 = (Get-FileHash -Algorithm SHA256 $plainArchive).Hash.ToLower()
    $encSha256   = (Get-FileHash -Algorithm SHA256 $encArchive).Hash.ToLower()
    $manifest = [ordered]@{
        backupId                  = $backupId
        sourceClusterId           = $TRUSTED_PROD_CLUSTER_ID
        sourceClusterHost         = $sourceHost
        sourceDatabase            = $TRUSTED_PROD_DB
        createdAtUtc              = $createdAtUtc
        mongoDatabaseToolsVersion = $toolsVersion
        plaintextArchiveSha256    = $plainSha256
        encryptedArchiveSha256    = $encSha256
        inventory                 = $inventoryObj
        encryption                = [ordered]@{ method = "age-v1"; keyId = $TRUSTED_BACKUP_AGE_KEY_ID }
        signing                   = [ordered]@{ method = "ssh-ed25519"; keyId = $TRUSTED_MANIFEST_SIGNING_KEY_ID }
    }
    [System.IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 10), [System.Text.UTF8Encoding]::new($false))

    & ssh-keygen -Y sign -f "$env:AURELIA_MANIFEST_SIGNING_KEY_FILE" -n aurelia-backup-manifest "$manifestPath"
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $manifestSigPath)) {
        throw "Manifest signing failed (exit $LASTEXITCODE)."
    }

    # 7. Streaming S3 upload (put-object <= 100 MB, dynamic multipart upload > 100 MB up to 5 TB decimal S3 limit)
    function Invoke-VerifiedS3Upload {
        param([string]$LocalPath, [string]$S3Key)
        $S3_MAX_OBJECT_BYTES = 5000000000000L  # AWS S3 documented 5 TB decimal maximum
        $localBytes          = [long](Get-Item $LocalPath).Length
        if ($localBytes -gt $S3_MAX_OBJECT_BYTES) {
            throw "INCOMPLETE BACKUP: '$LocalPath' ($localBytes bytes) exceeds S3 5 TB decimal maximum ($S3_MAX_OBJECT_BYTES bytes)."
        }
        $multipartCutoff  = 100MB
        $script:uploadAttempted = $true

        if ($localBytes -le $multipartCutoff) {
            $localShaB64 = Get-StreamSha256Base64 -FilePath $LocalPath
            & aws s3api put-object `
                --bucket "$env:AURELIA_BACKUP_S3_BUCKET" --key "$S3Key" --body "$LocalPath" `
                --server-side-encryption aws:kms --ssekms-key-id "$env:AURELIA_BACKUP_KMS_KEY_ID" `
                --checksum-sha256 "$localShaB64" | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "INCOMPLETE BACKUP: put-object failed for $S3Key (exit $LASTEXITCODE)." }

            $headJson = & aws s3api head-object --bucket "$env:AURELIA_BACKUP_S3_BUCKET" --key "$S3Key" --checksum-mode ENABLED
            if ($LASTEXITCODE -ne 0) { throw "INCOMPLETE BACKUP: head-object failed for $S3Key (exit $LASTEXITCODE)." }
            $head = $headJson | ConvertFrom-Json
            if ($head.ServerSideEncryption -ne "aws:kms" -or $head.SSEKMSKeyId -ne $env:AURELIA_BACKUP_KMS_KEY_ID -or
                $head.ContentLength -ne $localBytes -or -not $head.ChecksumSHA256 -or $head.ChecksumSHA256 -ne $localShaB64) {
                throw "INCOMPLETE BACKUP: S3 single-part verification mismatch for $S3Key."
            }
            return
        }

        # Dynamic part sizing: >= 64 MiB (min S3 part 5 MiB), <= 5 GiB max part, <= 10,000 parts
        $minPartForLimit = [long][Math]::Ceiling($localBytes / 10000.0)
        $partSizeBytes   = [long][Math]::Max(64MB, $minPartForLimit)
        if ($partSizeBytes -gt 5GB) {
            throw "INCOMPLETE BACKUP: Calculated part size ($partSizeBytes) exceeds S3 5 GiB part limit."
        }

        # Multipart upload for large archives (> 100 MB)
        $createJson = & aws s3api create-multipart-upload `
            --bucket "$env:AURELIA_BACKUP_S3_BUCKET" --key "$S3Key" `
            --server-side-encryption aws:kms --ssekms-key-id "$env:AURELIA_BACKUP_KMS_KEY_ID" `
            --checksum-algorithm SHA256
        if ($LASTEXITCODE -ne 0) { throw "INCOMPLETE BACKUP: create-multipart-upload failed for $S3Key." }
        $createObj = $null
        try {
            $createObj = $createJson | ConvertFrom-Json -ErrorAction Stop
        } catch {
            throw "CRITICAL ORPHAN MULTIPART ALERT: create-multipart-upload exited 0 for '$S3Key' but returned malformed JSON. Run Remove-IncompleteS3Backup or manually run 'aws s3api list-multipart-uploads --bucket $env:AURELIA_BACKUP_S3_BUCKET --prefix $S3Key' and abort any orphan upload."
        }
        $uploadId = if ($createObj -and $createObj.UploadId -is [string]) { $createObj.UploadId.Trim() } else { "" }
        if (-not $uploadId) {
            throw "CRITICAL ORPHAN MULTIPART ALERT: create-multipart-upload exited 0 for '$S3Key' with empty/unusable UploadId. Run Remove-IncompleteS3Backup or manually list and abort any orphan upload under '$S3Key'."
        }

        $partsCompleted  = [System.Collections.Generic.List[hashtable]]::new()
        $partTmp         = "$workDir\part.tmp"
        $mpJsonPath      = "$workDir\multipart-complete.json"
        $mpSucceeded     = $false
        $inStream        = $null
        $compositeHasher = [System.Security.Cryptography.IncrementalHash]::CreateHash([System.Security.Cryptography.HashAlgorithmName]::SHA256)
        try {
            $inStream   = [System.IO.File]::OpenRead($LocalPath)
            $partNumber = 1
            $buffer     = New-Object byte[] $partSizeBytes
            while ($true) {
                $totalRead = 0
                while ($totalRead -lt $partSizeBytes) {
                    $chunkRead = $inStream.Read($buffer, $totalRead, [int]($partSizeBytes - $totalRead))
                    if ($chunkRead -le 0) { break }
                    $totalRead += $chunkRead
                }
                if ($totalRead -le 0) { break }
                if ($partNumber -lt 1 -or $partNumber -gt 10000) {
                    throw "INCOMPLETE BACKUP: PartNumber $partNumber out of S3 range (1..10000) for $S3Key."
                }

                $outFs = [System.IO.File]::Create($partTmp)
                try { $outFs.Write($buffer, 0, $totalRead) } finally { $outFs.Dispose() }
                $partShaB64 = Get-StreamSha256Base64 -FilePath $partTmp
                $partRawSha = [Convert]::FromBase64String($partShaB64)
                $compositeHasher.AppendData($partRawSha)

                $upJson = & aws s3api upload-part `
                    --bucket "$env:AURELIA_BACKUP_S3_BUCKET" --key "$S3Key" --part-number $partNumber `
                    --upload-id "$uploadId" --body "$partTmp" --checksum-sha256 "$partShaB64"
                if ($LASTEXITCODE -ne 0) { throw "INCOMPLETE BACKUP: upload-part $partNumber failed for $S3Key." }
                $upObj = $upJson | ConvertFrom-Json
                if (-not $upObj.ETag) { throw "INCOMPLETE BACKUP: upload-part $partNumber returned empty ETag for $S3Key." }
                $partsCompleted.Add(@{ PartNumber = $partNumber; ETag = $upObj.ETag; ChecksumSHA256 = $partShaB64 })
                $partNumber++
            }
            if ($partsCompleted.Count -lt 1) {
                throw "INCOMPLETE BACKUP: zero parts uploaded for $S3Key."
            }
            $expectedCompositeShaB64 = "$([Convert]::ToBase64String($compositeHasher.GetHashAndReset()))-$($partsCompleted.Count)"

            $mpPayload = @{ Parts = $partsCompleted } | ConvertTo-Json -Depth 4 -Compress
            [System.IO.File]::WriteAllText($mpJsonPath, $mpPayload, [System.Text.UTF8Encoding]::new($false))
            & aws s3api complete-multipart-upload `
                --bucket "$env:AURELIA_BACKUP_S3_BUCKET" --key "$S3Key" `
                --upload-id "$uploadId" --multipart-upload "file://$mpJsonPath" | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "INCOMPLETE BACKUP: complete-multipart-upload failed for $S3Key." }

            $headJson = & aws s3api head-object --bucket "$env:AURELIA_BACKUP_S3_BUCKET" --key "$S3Key" --checksum-mode ENABLED
            if ($LASTEXITCODE -ne 0) { throw "INCOMPLETE BACKUP: head-object failed after multipart for $S3Key." }
            $head = $headJson | ConvertFrom-Json
            if ($head.ServerSideEncryption -ne "aws:kms" -or $head.SSEKMSKeyId -ne $env:AURELIA_BACKUP_KMS_KEY_ID -or
                $head.ContentLength -ne $localBytes -or -not $head.ChecksumSHA256 -or $head.ChecksumSHA256 -ne $expectedCompositeShaB64) {
                throw "INCOMPLETE BACKUP: S3 multipart verification mismatch for $S3Key (expected composite '$expectedCompositeShaB64', got '$($head.ChecksumSHA256)')."
            }
            $mpSucceeded = $true
        } finally {
            if ($inStream) { $inStream.Dispose() }
            $compositeHasher.Dispose()
            foreach ($tmp in @($partTmp, $mpJsonPath)) {
                if (Test-Path $tmp) { Remove-Item -Path $tmp -Force }
            }
            if (-not $mpSucceeded -and $uploadId) {
                & aws s3api abort-multipart-upload --bucket "$env:AURELIA_BACKUP_S3_BUCKET" --key "$S3Key" --upload-id "$uploadId" | Out-Null
            }
        }
    }

    Invoke-VerifiedS3Upload -LocalPath $encArchive      -S3Key "backups/$backupId/$backupId.archive.gz.age"
    Invoke-VerifiedS3Upload -LocalPath $manifestPath    -S3Key "backups/$backupId/$backupId.manifest.json"
    Invoke-VerifiedS3Upload -LocalPath $manifestSigPath -S3Key "backups/$backupId/$backupId.manifest.json.sig"

    $completeMarker = [ordered]@{ backupId = $backupId; status = "COMPLETED"; completedAtUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss'Z'") }
    [System.IO.File]::WriteAllText($completePath, ($completeMarker | ConvertTo-Json), [System.Text.UTF8Encoding]::new($false))
    Invoke-VerifiedS3Upload -LocalPath $completePath -S3Key "backups/$backupId/$backupId.COMPLETE.json"

    $backupSucceeded = $true
} catch {
    $backupError = $_
    $backupSucceeded = $false
} finally {
    Remove-Item Env:_AURELIA_VERIFIED_SRC_URI -ErrorAction SilentlyContinue
    try {
        if ($uploadAttempted -and -not $backupSucceeded) {
            try {
                Remove-IncompleteS3Backup -Bucket $env:AURELIA_BACKUP_S3_BUCKET -BackupId $backupId
            } catch {
                $cleanupErrors.Add("S3 cleanup failure: $($_.Exception.Message)")
            }
        }
    } finally {
        $sensitiveFiles = @(
            $tmpMongoConfig,
            $plainArchive,
            $encArchive,
            $manifestPath,
            $manifestSigPath,
            $completePath,
            "$workDir\part.tmp",
            "$workDir\multipart-complete.json"
        )
        foreach ($sensitive in $sensitiveFiles) {
            try {
                if ($sensitive -and (Test-Path $sensitive)) { Remove-Item -Path $sensitive -Force -ErrorAction Stop }
            } catch {
                $cleanupErrors.Add("Local cleanup failure for '$sensitive': $($_.Exception.Message)")
            }
        }
        try {
            if ($workDir -and (Test-Path $workDir)) { Remove-Item -Path $workDir -Force -Recurse -ErrorAction Stop }
        } catch {
            $cleanupErrors.Add("Local cleanup failure for directory '$workDir': $($_.Exception.Message)")
        }
    }
    if ($backupError -or $cleanupErrors.Count -gt 0) {
        $backupSucceeded = $false
        $parts = [System.Collections.Generic.List[string]]::new()
        if ($backupError) { $parts.Add("Backup failure: $($backupError.Exception.Message)") }
        if ($cleanupErrors.Count -gt 0) { $parts.Add("Cleanup failures: $($cleanupErrors -join ' | ')") }
        throw ($parts -join " || ")
    }
}
```

---

## 4. Authoritative Restore Helpers, Verification, Workflow & Reaper (`pwsh` 7.4+)

### Lease Identity, Continuous Heartbeat & Process Cancellation Limitation
- Every lease stores `leaseId` (32-hex GUID), `dbName`, `targetHost`, `backupId`, `state`, and `leaseVersion`. Every update/transition/claim requires exact `leaseId` + `dbName` + `targetHost` + `backupId` — never falling back to a broader query.
- **Native Process Cancellation Limitation:** `Wait-ProcessWithHeartbeat` continuously polls `$hbHandle.Job.State`, `$hbHandle.State.FailedCount`, and `$restoreDeadline` (`120m`) every 5 seconds while `mongorestore` runs. If heartbeat health is lost or the deadline expires, `Stop-Process -Force` terminates `mongorestore`; because terminating a native restore mid-write may leave partial collections in `$tempDb`, the workflow fails closed (never marking `completed`) and relies on `finally` → `Invoke-GuardedTempDbDrop` to remove the partial temporary database.

```powershell
function Assert-IsolatedRestoreClusterHost {
    param([Parameter(Mandatory)][string]$TargetUri)
    if ($TargetUri -ne $env:RESTORE_TEST_URI) { throw "Target mismatch: TargetUri != RESTORE_TEST_URI." }
    $targetHost = ([Uri]$TargetUri).Host
    if ($targetHost -ne $TRUSTED_RESTORE_TEST_ATLAS_HOST) { throw "Restore blocked: host '$targetHost' != trusted '$TRUSTED_RESTORE_TEST_ATLAS_HOST'." }
    if ($targetHost -eq $TRUSTED_PROD_ATLAS_HOST) { throw "Restore blocked: matches trusted production host." }
    if ($env:MONGO_URI -and ([Uri]$env:MONGO_URI).Host -eq $targetHost) { throw "Restore blocked: matches MONGO_URI." }
    if ($env:TEST_MONGO_URI -and ([Uri]$env:TEST_MONGO_URI).Host -eq $targetHost) { throw "Restore blocked: matches TEST_MONGO_URI." }
}

function Assert-IsolatedRestoreTarget {
    param([Parameter(Mandatory)][string]$TargetUri, [Parameter(Mandatory)][string]$TempDbName)
    Assert-IsolatedRestoreClusterHost -TargetUri $TargetUri
    if ($TempDbName -in @("test", "perfume_store_test", $TRUSTED_PROD_DB, "aurelia_restore_control", "admin", "local", "config")) {
        throw "CRITICAL IDENTITY ALERT: '$TempDbName' is a forbidden/protected database name."
    }
    if ($TempDbName -notmatch $TEMP_DB_REGEX) {
        throw "CRITICAL IDENTITY ALERT: '$TempDbName' does not match strict temporary DB convention '$TEMP_DB_REGEX'."
    }
}

function Invoke-LeaseTransition {
    param(
        [Parameter(Mandatory)][string]$TargetUri,
        [Parameter(Mandatory)][string]$LeaseId,
        [Parameter(Mandatory)][string]$DbName,
        [Parameter(Mandatory)][string]$BackupId,
        [Parameter(Mandatory)][string[]]$FromStates,
        [Parameter(Mandatory)][string]$ToState,
        [string]$ClaimOwner = ""
    )
    Assert-IsolatedRestoreTarget -TargetUri $TargetUri -TempDbName $DbName
    if ($LeaseId -notmatch $LEASE_ID_REGEX) { throw "Invalid LeaseId '$LeaseId'." }
    if ($BackupId -notmatch $BACKUP_ID_REGEX) { throw "Invalid BackupId '$BackupId'." }
    $fromJson = ConvertTo-Json -InputObject @($FromStates) -Compress

    $env:_AURELIA_VERIFIED_RESTORE_URI = $TargetUri
    try {
        $res = & mongosh --nodb --quiet --eval "
          const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
          const col = conn.getSiblingDB('aurelia_restore_control').getCollection('restore_leases');
          const filter = {
            leaseId: '$LeaseId', dbName: '$DbName', backupId: '$BackupId',
            targetHost: '$TRUSTED_RESTORE_TEST_ATLAS_HOST', state: { `$in: $fromJson }
          };
          if ('$ClaimOwner') { filter.claimOwner = '$ClaimOwner'; }
          const update = { `$set: { state: '$ToState', updatedAtUtc: new Date() }, `$inc: { leaseVersion: 1 } };
          if ('$ToState' === 'deleted') {
            update.`$unset = { claimOwner: '' };
            update.`$set.deletedExpireAtUtc = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          }
          const doc = col.findOneAndUpdate(filter, update, { returnDocument: 'after' });
          print(doc ? 'OK' : 'CONFLICT');
        "
        if ($LASTEXITCODE -ne 0 -or ($res | Select-Object -Last 1) -ne "OK") {
            throw "Atomic lease transition failed for '$DbName' (lease '$LeaseId') -> '$ToState' (result: $res, exit: $LASTEXITCODE)."
        }
    } finally {
        Remove-Item Env:_AURELIA_VERIFIED_RESTORE_URI -ErrorAction SilentlyContinue
    }
}

function Start-RestoreHeartbeatJob {
    param(
        [Parameter(Mandatory)][string]$TargetUri,
        [Parameter(Mandatory)][string]$LeaseId,
        [Parameter(Mandatory)][string]$DbName,
        [Parameter(Mandatory)][string]$BackupId,
        [int]$CommandTimeoutSeconds = 60,
        [int]$IntervalSeconds = 300
    )
    Assert-IsolatedRestoreTarget -TargetUri $TargetUri -TempDbName $DbName
    $state = [hashtable]::Synchronized(@{
        Stop                       = $false
        FailedCount                = 0
        LastError                  = $null
        LastSuccessfulHeartbeatUtc = (Get-Date).ToUniversalTime()
        ActiveChildPid             = $null
    })
    $job = Start-ThreadJob -ArgumentList $TargetUri, $LeaseId, $DbName, $BackupId, $TRUSTED_RESTORE_TEST_ATLAS_HOST, $state, $CommandTimeoutSeconds, $IntervalSeconds -ScriptBlock {
        param($UriVal, $LId, $TargetDb, $BId, $ExpectedHost, $Shared, $TimeoutSec, $IntervalSec)
        $env:_AURELIA_HB_URI = $UriVal
        try {
            $sleepSteps = [Math]::Max(1, [Math]::Ceiling($IntervalSec / 5.0))
            while (-not $Shared.Stop) {
                for ($i = 0; $i -lt $sleepSteps -and -not $Shared.Stop; $i++) { Start-Sleep -Seconds 5 }
                if ($Shared.Stop) { break }
                $js = "
                  const conn = connect(process.env._AURELIA_HB_URI);
                  const now = new Date();
                  const doc = conn.getSiblingDB('aurelia_restore_control').getCollection('restore_leases').findOneAndUpdate(
                    { leaseId: '$LId', dbName: '$TargetDb', backupId: '$BId', targetHost: '$ExpectedHost', state: { `$in: ['active','verifying'] } },
                    { `$set: { lastHeartbeatAtUtc: now, updatedAtUtc: now } },
                    { returnDocument: 'after' }
                  );
                  print(doc ? 'OK' : 'NONE');
                "
                $psi = [System.Diagnostics.ProcessStartInfo]::new("mongosh")
                $psi.UseShellExecute = $false
                $psi.RedirectStandardOutput = $true
                $psi.RedirectStandardError = $true
                $psi.ArgumentList.Add("--nodb")
                $psi.ArgumentList.Add("--quiet")
                $psi.ArgumentList.Add("--eval")
                $psi.ArgumentList.Add($js)

                $proc = $null
                try {
                    $proc = [System.Diagnostics.Process]::Start($psi)
                    $Shared.ActiveChildPid = $proc.Id
                    $exited = $proc.WaitForExit($TimeoutSec * 1000)
                    if (-not $exited) {
                        try { $proc.Kill($true) } catch { try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {} }
                        $Shared.FailedCount += 1
                        $Shared.LastError = "Heartbeat mongosh timed out after ${TimeoutSec}s for '$TargetDb' (lease '$LId')."
                        break
                    }
                    $stdout = $proc.StandardOutput.ReadToEnd().Trim()
                    $stderr = $proc.StandardError.ReadToEnd().Trim()
                    $lastLine = ($stdout -split '\r?\n' | Select-Object -Last 1)
                    if ($proc.ExitCode -ne 0 -or $lastLine -ne "OK") {
                        $Shared.FailedCount += 1
                        $Shared.LastError = "Heartbeat failed for '$TargetDb' (lease '$LId', exit: $($proc.ExitCode), out: $lastLine, err: $stderr)"
                        break
                    }
                    $Shared.LastSuccessfulHeartbeatUtc = (Get-Date).ToUniversalTime()
                } finally {
                    $Shared.ActiveChildPid = $null
                    if ($proc) { $proc.Dispose() }
                }
            }
        } finally {
            Remove-Item Env:_AURELIA_HB_URI -ErrorAction SilentlyContinue
        }
    }
    return @{ Job = $job; State = $state }
}

function Assert-HeartbeatHealthyAndWithinDeadline {
    param(
        [Parameter(Mandatory)]$HeartbeatHandle,
        [Parameter(Mandatory)][datetime]$DeadlineUtc,
        [int]$MaxHeartbeatAgeSeconds = 540  # 9m (< 15m reaper threshold; accommodates 5m interval + 60s command timeout)
    )
    $nowUtc = (Get-Date).ToUniversalTime()
    if ($nowUtc -gt $DeadlineUtc) {
        throw "Restore exceeded 120-minute maximum active duration."
    }
    if ($HeartbeatHandle.State.FailedCount -gt 0) {
        throw "Fail-closed abort (heartbeat lost): $($HeartbeatHandle.State.LastError)"
    }
    if ($HeartbeatHandle.Job.State -in @("Failed","Stopped","Completed")) {
        throw "Fail-closed abort: heartbeat background job exited unexpectedly (state: $($HeartbeatHandle.Job.State))."
    }
    $lastOk = $HeartbeatHandle.State.LastSuccessfulHeartbeatUtc
    if (-not $lastOk -or ($nowUtc - $lastOk).TotalSeconds -gt $MaxHeartbeatAgeSeconds) {
        $ageStr = if ($lastOk) { [Math]::Round(($nowUtc - $lastOk).TotalSeconds, 1) } else { "never" }
        throw "Fail-closed abort (stale heartbeat): last successful heartbeat age=${ageStr}s exceeds limit ${MaxHeartbeatAgeSeconds}s."
    }
}

function Wait-ProcessWithHeartbeat {
    param(
        [Parameter(Mandatory)][System.Diagnostics.Process]$Process,
        [Parameter(Mandatory)]$HeartbeatHandle,
        [Parameter(Mandatory)][datetime]$DeadlineUtc,
        [int]$MaxHeartbeatAgeSeconds = 540
    )
    while (-not $Process.HasExited) {
        try {
            Assert-HeartbeatHealthyAndWithinDeadline -HeartbeatHandle $HeartbeatHandle -DeadlineUtc $DeadlineUtc -MaxHeartbeatAgeSeconds $MaxHeartbeatAgeSeconds
        } catch {
            try { Stop-Process -Id $Process.Id -Force -ErrorAction SilentlyContinue } catch {}
            throw $_
        }
        Start-Sleep -Seconds 5
    }
    $Process.WaitForExit()
}

function Invoke-NativeWithHeartbeat {
    param(
        [Parameter(Mandatory)][string]$FilePath,
        [Parameter(Mandatory)][string[]]$ArgumentList,
        [Parameter(Mandatory)]$HeartbeatHandle,
        [Parameter(Mandatory)][datetime]$DeadlineUtc,
        [int]$CommandTimeoutSeconds = 900,
        [int]$MaxHeartbeatAgeSeconds = 540,
        [int]$PollMilliseconds = 1000
    )
    Assert-HeartbeatHealthyAndWithinDeadline -HeartbeatHandle $HeartbeatHandle -DeadlineUtc $DeadlineUtc -MaxHeartbeatAgeSeconds $MaxHeartbeatAgeSeconds
    $psi = [System.Diagnostics.ProcessStartInfo]::new($FilePath)
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    foreach ($arg in $ArgumentList) { $psi.ArgumentList.Add($arg) }

    $proc = $null
    $cmdDeadlineUtc = (Get-Date).ToUniversalTime().AddSeconds($CommandTimeoutSeconds)
    try {
        $proc = [System.Diagnostics.Process]::Start($psi)
        $stdoutTask = $proc.StandardOutput.ReadToEndAsync()
        $stderrTask = $proc.StandardError.ReadToEndAsync()
        while (-not $proc.HasExited) {
            try {
                Assert-HeartbeatHealthyAndWithinDeadline -HeartbeatHandle $HeartbeatHandle -DeadlineUtc $DeadlineUtc -MaxHeartbeatAgeSeconds $MaxHeartbeatAgeSeconds
                if ((Get-Date).ToUniversalTime() -gt $cmdDeadlineUtc) {
                    throw "Fail-closed abort: '$FilePath' exceeded command timeout of ${CommandTimeoutSeconds}s."
                }
            } catch {
                try { $proc.Kill($true) } catch { try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {} }
                throw $_
            }
            Start-Sleep -Milliseconds $PollMilliseconds
        }
        $proc.WaitForExit()
        return @{
            ExitCode = $proc.ExitCode
            StdOut   = $stdoutTask.GetAwaiter().GetResult()
            StdErr   = $stderrTask.GetAwaiter().GetResult()
        }
    } finally {
        if ($proc) { $proc.Dispose() }
    }
}

function Stop-RestoreHeartbeatJob {
    param($HeartbeatHandle)
    if ($null -eq $HeartbeatHandle) { return }
    $HeartbeatHandle.State.Stop = $true
    if ($HeartbeatHandle.State.ActiveChildPid) {
        try { Stop-Process -Id $HeartbeatHandle.State.ActiveChildPid -Force -ErrorAction SilentlyContinue } catch {}
    }
    Wait-Job -Job $HeartbeatHandle.Job -Timeout 15 | Out-Null
    Receive-Job -Job $HeartbeatHandle.Job -ErrorAction SilentlyContinue | Out-Null
    Remove-Job -Job $HeartbeatHandle.Job -Force -ErrorAction SilentlyContinue
}

function Invoke-GuardedTempDbDrop {
    param(
        [Parameter(Mandatory)][string]$TargetUri,
        [Parameter(Mandatory)][string]$LeaseId,
        [Parameter(Mandatory)][string]$TempDbName,
        [Parameter(Mandatory)][string]$BackupId,
        [string[]]$AllowedStates = @("completed","failed","abandoned")
    )
    Assert-IsolatedRestoreTarget -TargetUri $TargetUri -TempDbName $TempDbName
    if ($LeaseId -notmatch $LEASE_ID_REGEX) { throw "Invalid LeaseId '$LeaseId'." }
    if ($BackupId -notmatch $BACKUP_ID_REGEX) { throw "Invalid BackupId '$BackupId'." }
    $claimOwner  = "drop-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
    $allowedJson = ConvertTo-Json -InputObject @($AllowedStates) -Compress

    $env:_AURELIA_VERIFIED_RESTORE_URI = $TargetUri
    try {
        # 1. Atomically claim exact lease by leaseId + dbName + targetHost + backupId
        $claimJson = & mongosh --nodb --quiet --eval "
          const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
          const col = conn.getSiblingDB('aurelia_restore_control').getCollection('restore_leases');
          const doc = col.findOneAndUpdate(
            {
              leaseId: '$LeaseId', dbName: '$TempDbName', backupId: '$BackupId',
              targetHost: '$TRUSTED_RESTORE_TEST_ATLAS_HOST', state: { `$in: $allowedJson },
              claimOwner: { `$exists: false }
            },
            { `$set: { state: 'deleting', claimOwner: '$claimOwner', claimedAtUtc: new Date(), updatedAtUtc: new Date() }, `$inc: { leaseVersion: 1 } },
            { returnDocument: 'after' }
          );
          print(doc ? JSON.stringify({ leaseId: doc.leaseId, dbName: doc.dbName, targetHost: doc.targetHost, backupId: doc.backupId, claimOwner: doc.claimOwner }) : 'SKIPPED');
        "
        if ($LASTEXITCODE -ne 0) { throw "Lease claim failed for '$TempDbName' (exit $LASTEXITCODE)." }
        $claimOut = ($claimJson | Select-Object -Last 1)
        if ($claimOut -eq "SKIPPED") { throw "Aborting dropDatabase: lease '$LeaseId' missing, claimed, or invalid state/metadata." }
        $claimed = $claimOut | ConvertFrom-Json
        if ($claimed.leaseId -ne $LeaseId -or $claimed.dbName -ne $TempDbName -or
            $claimed.targetHost -ne $TRUSTED_RESTORE_TEST_ATLAS_HOST -or $claimed.backupId -ne $BackupId -or
            $claimed.claimOwner -ne $claimOwner) {
            throw "CRITICAL IDENTITY ALERT: claimed lease metadata mismatch for '$TempDbName'."
        }

        Assert-IsolatedRestoreTarget -TargetUri $TargetUri -TempDbName $TempDbName
        & mongosh --nodb --quiet --eval "
          const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
          const targetDb = conn.getSiblingDB('$TempDbName');
          if (targetDb.getName() !== '$TempDbName') { throw new Error('DB name mismatch'); }
          targetDb.dropDatabase();
        "
        if ($LASTEXITCODE -ne 0) { throw "CRITICAL CLEANUP FAILURE: dropDatabase failed for '$TempDbName' (exit $LASTEXITCODE)." }

        $dbListJson = & mongosh --nodb --quiet --eval "
          const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
          JSON.stringify(conn.getSiblingDB('admin').adminCommand({ listDatabases: 1 }).databases.map(d => d.name));
        "
        if ($LASTEXITCODE -ne 0) { throw "CRITICAL CLEANUP FAILURE: listDatabases failed (exit $LASTEXITCODE)." }
        if (($dbListJson | ConvertFrom-Json) -contains $TempDbName) {
            throw "CRITICAL CLEANUP FAILURE: '$TempDbName' still exists in listDatabases."
        }
    } finally {
        Remove-Item Env:_AURELIA_VERIFIED_RESTORE_URI -ErrorAction SilentlyContinue
    }

    try {
        Invoke-LeaseTransition -TargetUri $TargetUri -LeaseId $LeaseId -DbName $TempDbName -BackupId $BackupId -FromStates @("deleting") -ToState "deleted" -ClaimOwner $claimOwner
    } catch {
        throw "CRITICAL LEASE RECONCILIATION REQUIRED: '$TempDbName' dropped, but 'deleting' -> 'deleted' failed: $_"
    }
}

function Invoke-PostRestoreVerification {
    param(
        [Parameter(Mandatory)][string]$TargetUri,
        [Parameter(Mandatory)][string]$TempDbName,
        [Parameter(Mandatory)]$ManifestInventory,
        $HeartbeatHandle = $null,
        [datetime]$DeadlineUtc = ([datetime]::UtcNow.AddMinutes(120)),
        [int]$CommandTimeoutSeconds = 600
    )
    Assert-IsolatedRestoreTarget -TargetUri $TargetUri -TempDbName $TempDbName
    $invJson = $ManifestInventory | ConvertTo-Json -Depth 8 -Compress
    $env:_AURELIA_VERIFIED_RESTORE_URI = $TargetUri
    $env:_AURELIA_EXPECTED_INV = $invJson
    try {
        $verifyJs = "
          const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
          const expected = JSON.parse(process.env._AURELIA_EXPECTED_INV);
          const dbs = conn.getSiblingDB('admin').adminCommand({ listDatabases: 1 }).databases.map(d => d.name);
          if (!dbs.includes('$TempDbName')) { throw new Error('Restored DB missing from listDatabases'); }
          const tdb = conn.getSiblingDB('$TempDbName');
          const actualCols = tdb.getCollectionNames().filter(n => !n.startsWith('system.'));
          const expectedColNames = new Set((expected.collections || []).map(c => c.name));
          const report = { dbName: '$TempDbName', checkedAtUtc: new Date().toISOString(), failures: [], collections: [] };

          for (const actColName of actualCols) {
            if (!expectedColNames.has(actColName)) {
              report.failures.push('Unexpected collection: ' + actColName);
              report.collections.push({ name: actColName, expectedCount: null, actualCount: tdb.getCollection(actColName).countDocuments({}), indexMatch: false, result: 'FAIL' });
            }
          }

          const canonicalize = (val) => {
            if (val === null || val === undefined) return null;
            if (Array.isArray(val)) return val.map(canonicalize);
            if (typeof val === 'object') {
              const sorted = {};
              for (const k of Object.keys(val).sort()) sorted[k] = canonicalize(val[k]);
              return sorted;
            }
            return val;
          };

          for (const expCol of (expected.collections || [])) {
            if (!actualCols.includes(expCol.name)) {
              report.failures.push('Missing collection: ' + expCol.name);
              report.collections.push({ name: expCol.name, expectedCount: expCol.documentCount, actualCount: null, indexMatch: false, result: 'FAIL' });
              continue;
            }
            const actualCount = tdb.getCollection(expCol.name).countDocuments({});
            let colPassed = true;
            if (actualCount !== expCol.documentCount) {
              report.failures.push('Count mismatch on ' + expCol.name + ': expected ' + expCol.documentCount + ', actual ' + actualCount);
              colPassed = false;
            }
            const actualIndexes = tdb.getCollection(expCol.name).getIndexes();
            const expectedIndexNames = new Set((expCol.indexes || []).map(i => i.name));
            let indexPassed = true;
            for (const actIx of actualIndexes) {
              if (!expectedIndexNames.has(actIx.name)) {
                report.failures.push('Unexpected index ' + actIx.name + ' on ' + expCol.name);
                indexPassed = false;
              }
            }
            for (const expIx of (expCol.indexes || [])) {
              const actIx = actualIndexes.find(i => i.name === expIx.name);
              if (!actIx) {
                report.failures.push('Missing index ' + expIx.name + ' on ' + expCol.name);
                indexPassed = false;
                continue;
              }
              const norm = (ix) => JSON.stringify({
                keyOrdered: Object.entries(ix.key || {}),
                options: canonicalize({
                  unique: Boolean(ix.unique),
                  sparse: Boolean(ix.sparse),
                  expireAfterSeconds: ix.expireAfterSeconds ?? null,
                  partialFilterExpression: ix.partialFilterExpression ?? null,
                  collation: ix.collation ?? null,
                  weights: ix.weights ?? null,
                  default_language: ix.default_language ?? null,
                  language_override: ix.language_override ?? null,
                  textIndexVersion: ix.textIndexVersion ?? null,
                  hidden: Boolean(ix.hidden),
                  wildcardProjection: ix.wildcardProjection ?? null
                })
              });
              if (norm(actIx) !== norm(expIx)) {
                report.failures.push('Index definition mismatch for ' + expIx.name + ' on ' + expCol.name);
                indexPassed = false;
              }
            }
            if (!indexPassed) { colPassed = false; }
            report.collections.push({ name: expCol.name, expectedCount: expCol.documentCount, actualCount, indexMatch: indexPassed, result: colPassed ? 'PASS' : 'FAIL' });
          }

          // Sample referential & required-field checks
          if (actualCols.includes('orders') && actualCols.includes('users')) {
            const sampleOrder = tdb.orders.findOne({ user: { `$exists: true } });
            if (sampleOrder) {
              if (!sampleOrder.orderNumber || !sampleOrder.user) report.failures.push('Order missing orderNumber/user');
              const u = tdb.users.findOne({ _id: sampleOrder.user });
              if (!u) report.failures.push('Orphan order.user reference: ' + sampleOrder.orderNumber);
            }
          }
          if (actualCols.includes('products') && actualCols.includes('categories')) {
            const sampleProd = tdb.products.findOne({ category: { `$exists: true } });
            if (sampleProd && !tdb.categories.findOne({ _id: sampleProd.category })) {
              report.failures.push('Orphan product.category reference: ' + sampleProd.slug);
            }
          }
          print(JSON.stringify(report));
        "
        if ($null -ne $HeartbeatHandle) {
            $execRes = Invoke-NativeWithHeartbeat -FilePath "mongosh" -ArgumentList @("--nodb","--quiet","--eval",$verifyJs) `
                -HeartbeatHandle $HeartbeatHandle -DeadlineUtc $DeadlineUtc -CommandTimeoutSeconds $CommandTimeoutSeconds
            if ($execRes.ExitCode -ne 0) { throw "Post-restore verification script failed (exit $($execRes.ExitCode), err: $($execRes.StdErr))." }
            $verifyOut = $execRes.StdOut -split '\r?\n'
        } else {
            $verifyOut = & mongosh --nodb --quiet --eval $verifyJs
            if ($LASTEXITCODE -ne 0) { throw "Post-restore verification script failed (exit $LASTEXITCODE)." }
        }
        $reportObj = ($verifyOut | Where-Object { $_ } | Select-Object -Last 1) | ConvertFrom-Json
        if ($reportObj.failures.Count -gt 0) {
            throw "POST-RESTORE VERIFICATION FAILED: $($reportObj.failures -join '; ')"
        }
        return $reportObj
    } finally {
        Remove-Item Env:_AURELIA_VERIFIED_RESTORE_URI -ErrorAction SilentlyContinue
        Remove-Item Env:_AURELIA_EXPECTED_INV -ErrorAction SilentlyContinue
    }
}
```

### Authoritative Restore Workflow (`pwsh` 7.4+)

```powershell
$ErrorActionPreference = "Stop"

$requiredRestoreEnv = @("RESTORE_TEST_URI","AURELIA_RESTORE_BACKUP_ID","AURELIA_BACKUP_S3_BUCKET","AURELIA_BACKUP_AGE_KEY_FILE","AURELIA_MANIFEST_ALLOWED_SIGNERS","AURELIA_MANIFEST_SIGNER_IDENTITY")
foreach ($varName in $requiredRestoreEnv) {
    if (-not (Get-Item "Env:$varName" -ErrorAction SilentlyContinue).Value) { throw "Restore preflight failed: missing '$varName'." }
}
foreach ($cmd in @("mongorestore", "mongosh", "age", "ssh-keygen", "aws", "Start-ThreadJob")) { $null = Get-Command $cmd -ErrorAction Stop }

$backupId = $env:AURELIA_RESTORE_BACKUP_ID.Trim()
if (-not $backupId -or $backupId -notmatch $BACKUP_ID_REGEX) { throw "Invalid or blank AURELIA_RESTORE_BACKUP_ID: '$backupId'." }

$leaseId          = [guid]::NewGuid().ToString("N")
$attemptRand      = $leaseId.Substring(0, 6)
$attemptStamp     = (Get-Date).ToUniversalTime().ToString("yyyyMMddTHHmmssZ")
$tempDb           = "aurelia_restore_verify_${attemptStamp}_${attemptRand}"
$workDir          = "C:\secure-temp-backups\restore-$backupId-$attemptRand"

$tmpRestoreConfig = "$workDir\mongorestore.config.yaml"
$completePath     = "$workDir\$backupId.COMPLETE.json"
$encArchive       = "$workDir\$backupId.archive.gz.age"
$manifestPath     = "$workDir\$backupId.manifest.json"
$manifestSigPath  = "$manifestPath.sig"
$decArchive       = "$workDir\$backupId.decrypted.archive.gz"
$hbHandle         = $null
$leaseCreated     = $false
$restoreSucceeded = $false
$restoreError     = $null
$cleanupErrors    = [System.Collections.Generic.List[string]]::new()
$restoreDeadline  = (Get-Date).ToUniversalTime().AddMinutes(120)

# Outer try/finally begins BEFORE creating temp directory or downloading any S3 artifacts
try {
    Assert-IsolatedRestoreTarget -TargetUri $env:RESTORE_TEST_URI -TempDbName $tempDb
    New-SecureTempDirectory -Path $workDir

    # 1. Download and validate COMPLETE marker content
    & aws s3api get-object --bucket "$env:AURELIA_BACKUP_S3_BUCKET" --key "backups/$backupId/$backupId.COMPLETE.json" "$completePath" | Out-Null
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $completePath) -or (Get-Item $completePath).Length -le 0) {
        throw "Backup '$backupId' has no readable COMPLETE marker - refusing incomplete backup."
    }
    $completeObj = Get-Content $completePath -Raw -Encoding utf8 | ConvertFrom-Json
    $compUtc = [DateTime]::MinValue
    if ($completeObj.backupId -ne $backupId -or $completeObj.status -ne "COMPLETED" -or
        $completeObj.completedAtUtc -notmatch '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$' -or
        -not [DateTime]::TryParseExact($completeObj.completedAtUtc,"yyyy-MM-ddTHH:mm:ssZ",[System.Globalization.CultureInfo]::InvariantCulture,[System.Globalization.DateTimeStyles]::AssumeUniversal,[ref]$compUtc)) {
        throw "COMPLETE marker validation failed for '$backupId'."
    }

    # 2. Download encrypted archive, manifest, and signature
    foreach ($dl in @(
        @{ Key = "backups/$backupId/$backupId.archive.gz.age";    Out = $encArchive },
        @{ Key = "backups/$backupId/$backupId.manifest.json";     Out = $manifestPath },
        @{ Key = "backups/$backupId/$backupId.manifest.json.sig"; Out = $manifestSigPath }
    )) {
        & aws s3api get-object --bucket "$env:AURELIA_BACKUP_S3_BUCKET" --key "$($dl.Key)" "$($dl.Out)" | Out-Null
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path $dl.Out) -or (Get-Item $dl.Out).Length -le 0) {
            throw "Download failed or empty artifact: $($dl.Key)."
        }
    }

    # 3. Verify allowed_signers fingerprint & byte-safe detached signature BEFORE trusting manifest
    if ((Get-FileHash -Algorithm SHA256 $env:AURELIA_MANIFEST_ALLOWED_SIGNERS).Hash.ToLower() -ne $TRUSTED_ALLOWED_SIGNERS_SHA256) {
        throw "allowed_signers SHA-256 mismatch."
    }
    $verifyProc = Start-Process -FilePath "ssh-keygen" `
        -ArgumentList @("-Y","verify","-f",$env:AURELIA_MANIFEST_ALLOWED_SIGNERS,"-I",$env:AURELIA_MANIFEST_SIGNER_IDENTITY,"-n","aurelia-backup-manifest","-s",$manifestSigPath) `
        -RedirectStandardInput $manifestPath -NoNewWindow -Wait -PassThru
    if ($verifyProc.ExitCode -ne 0) { throw "Manifest signature verification failed (exit $($verifyProc.ExitCode))." }

    # 4. Strict manifest schema, inventory & origin validation
    $manifest = Get-Content $manifestPath -Raw -Encoding utf8 | ConvertFrom-Json
    if ($null -eq $manifest -or $manifest -isnot [PSCustomObject]) { throw "Manifest root must be JSON object." }
    $expectedTop = @("backupId","sourceClusterId","sourceClusterHost","sourceDatabase","createdAtUtc","mongoDatabaseToolsVersion","plaintextArchiveSha256","encryptedArchiveSha256","inventory","encryption","signing")
    $actualTop   = @($manifest.PSObject.Properties.Name)
    if (($actualTop | Where-Object { $_ -notin $expectedTop }).Count -gt 0 -or ($expectedTop | Where-Object { $_ -notin $actualTop }).Count -gt 0) {
        throw "Manifest rejected: missing or unexpected top-level fields."
    }
    foreach ($k in @("backupId","sourceClusterId","sourceClusterHost","sourceDatabase","createdAtUtc","mongoDatabaseToolsVersion","plaintextArchiveSha256","encryptedArchiveSha256")) {
        if ($manifest.$k -isnot [string] -or [string]::IsNullOrWhiteSpace($manifest.$k)) { throw "Manifest rejected: '$k' invalid." }
    }
    $parsedUtc = [DateTime]::MinValue
    if ($manifest.createdAtUtc -notmatch '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$' -or
        -not [DateTime]::TryParseExact($manifest.createdAtUtc,"yyyy-MM-ddTHH:mm:ssZ",[System.Globalization.CultureInfo]::InvariantCulture,[System.Globalization.DateTimeStyles]::AssumeUniversal,[ref]$parsedUtc)) {
        throw "Manifest rejected: invalid UTC timestamp."
    }
    if ($manifest.mongoDatabaseToolsVersion -notmatch '^\d+\.\d+\.\d+$') { throw "Manifest rejected: invalid tools version." }
    if ($manifest.plaintextArchiveSha256 -notmatch '^[0-9a-f]{64}$' -or $manifest.encryptedArchiveSha256 -notmatch '^[0-9a-f]{64}$') {
        throw "Manifest rejected: malformed SHA-256."
    }
    if ($manifest.backupId -ne $backupId -or $manifest.sourceClusterHost -ne $TRUSTED_PROD_ATLAS_HOST -or
        $manifest.sourceClusterId -ne $TRUSTED_PROD_CLUSTER_ID -or $manifest.sourceDatabase -ne $TRUSTED_PROD_DB) {
        throw "Manifest rejected: identity or origin mismatch."
    }
    if ($null -eq $manifest.inventory -or $null -eq $manifest.inventory.collections) { throw "Manifest rejected: missing inventory." }
    if ($null -eq $manifest.encryption -or @($manifest.encryption.PSObject.Properties.Name | Sort-Object) -join "," -ne "keyId,method" -or
        $manifest.encryption.method -ne "age-v1" -or $manifest.encryption.keyId -ne $TRUSTED_BACKUP_AGE_KEY_ID) {
        throw "Manifest rejected: invalid encryption metadata."
    }
    if ($null -eq $manifest.signing -or @($manifest.signing.PSObject.Properties.Name | Sort-Object) -join "," -ne "keyId,method" -or
        $manifest.signing.method -ne "ssh-ed25519" -or $manifest.signing.keyId -ne $TRUSTED_MANIFEST_SIGNING_KEY_ID) {
        throw "Manifest rejected: invalid signing metadata."
    }

    # 5. Register 'active' lease with unique leaseId and start concurrent heartbeat job
    $env:_AURELIA_VERIFIED_RESTORE_URI = $env:RESTORE_TEST_URI
    & mongosh --nodb --quiet --eval "
      const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
      const col = conn.getSiblingDB('aurelia_restore_control').getCollection('restore_leases');
      col.createIndex({ leaseId: 1 }, { unique: true });
      col.createIndex({ dbName: 1 }, { unique: true });
      const now = new Date();
      const exp = new Date(now.getTime() + 23 * 60 * 60 * 1000);
      col.insertOne({
        leaseId: '$leaseId', dbName: '$tempDb', targetHost: '$TRUSTED_RESTORE_TEST_ATLAS_HOST', backupId: '$backupId',
        state: 'active', leaseVersion: 1, createdAtUtc: now, lastHeartbeatAtUtc: now, updatedAtUtc: now, expiresAtUtc: exp
      });
    "
    Remove-Item Env:_AURELIA_VERIFIED_RESTORE_URI -ErrorAction SilentlyContinue
    if ($LASTEXITCODE -ne 0) { throw "Failed to create active restore lease (exit $LASTEXITCODE)." }
    $leaseCreated = $true
    $hbHandle = Start-RestoreHeartbeatJob -TargetUri $env:RESTORE_TEST_URI -LeaseId $leaseId -DbName $tempDb -BackupId $backupId

    # 6. Verify checksums, decrypt, dry-run validate, and check empty destination (all heartbeat-monitored)
    if ((Get-FileHash -Algorithm SHA256 $encArchive).Hash.ToLower() -ne $manifest.encryptedArchiveSha256) { throw "Encrypted SHA-256 mismatch." }
    $decRes = Invoke-NativeWithHeartbeat -FilePath "age" `
        -ArgumentList @("--decrypt","-i",$env:AURELIA_BACKUP_AGE_KEY_FILE,"-o",$decArchive,$encArchive) `
        -HeartbeatHandle $hbHandle -DeadlineUtc $restoreDeadline -CommandTimeoutSeconds 900
    if ($decRes.ExitCode -ne 0) { throw "age decryption failed (exit $($decRes.ExitCode))." }
    if ((Get-FileHash -Algorithm SHA256 $decArchive).Hash.ToLower() -ne $manifest.plaintextArchiveSha256) { throw "Plaintext SHA-256 mismatch." }
    $dryRes = Invoke-NativeWithHeartbeat -FilePath "mongorestore" `
        -ArgumentList @("--archive=$decArchive","--gzip","--dryRun") `
        -HeartbeatHandle $hbHandle -DeadlineUtc $restoreDeadline -CommandTimeoutSeconds 900
    if ($dryRes.ExitCode -ne 0) { throw "mongorestore --dryRun failed (exit $($dryRes.ExitCode))." }

    $env:_AURELIA_VERIFIED_RESTORE_URI = $env:RESTORE_TEST_URI
    try {
        $collRes = Invoke-NativeWithHeartbeat -FilePath "mongosh" `
            -ArgumentList @("--nodb","--quiet","--eval","const c = connect(process.env._AURELIA_VERIFIED_RESTORE_URI); print(c.getSiblingDB('$tempDb').getCollectionNames().length);") `
            -HeartbeatHandle $hbHandle -DeadlineUtc $restoreDeadline -CommandTimeoutSeconds 120
    } finally {
        Remove-Item Env:_AURELIA_VERIFIED_RESTORE_URI -ErrorAction SilentlyContinue
    }
    $collCount = ($collRes.StdOut -split '\r?\n' | Where-Object { $_ } | Select-Object -Last 1)
    if ($collRes.ExitCode -ne 0 -or [int]$collCount -ne 0) { throw "Destination DB '$tempDb' check failed or non-empty." }

    Assert-HeartbeatHealthyAndWithinDeadline -HeartbeatHandle $hbHandle -DeadlineUtc $restoreDeadline
    Assert-IsolatedRestoreTarget -TargetUri $env:RESTORE_TEST_URI -TempDbName $tempDb

    # 7. Restore with continuous heartbeat monitoring (Invoke-NativeWithHeartbeat)
    Write-ProtectedMongoConfig -ConfigPath $tmpRestoreConfig -UriValue $env:RESTORE_TEST_URI
    $restoreRes = Invoke-NativeWithHeartbeat -FilePath "mongorestore" `
        -ArgumentList @("--config=$tmpRestoreConfig", "--nsFrom=$($manifest.sourceDatabase).*", "--nsTo=$tempDb.*", "--archive=$decArchive", "--gzip") `
        -HeartbeatHandle $hbHandle -DeadlineUtc $restoreDeadline -CommandTimeoutSeconds 7200
    if ($restoreRes.ExitCode -ne 0) { throw "mongorestore failed (exit $($restoreRes.ExitCode))." }

    Assert-HeartbeatHealthyAndWithinDeadline -HeartbeatHandle $hbHandle -DeadlineUtc $restoreDeadline
    Invoke-LeaseTransition -TargetUri $env:RESTORE_TEST_URI -LeaseId $leaseId -DbName $tempDb -BackupId $backupId -FromStates @("active") -ToState "verifying"

    # 8. Actual post-restore verification with continuous heartbeat monitoring (never mark completed on exit 0 alone)
    Assert-HeartbeatHealthyAndWithinDeadline -HeartbeatHandle $hbHandle -DeadlineUtc $restoreDeadline
    $verifyReport = Invoke-PostRestoreVerification -TargetUri $env:RESTORE_TEST_URI -TempDbName $tempDb -ManifestInventory $manifest.inventory -HeartbeatHandle $hbHandle -DeadlineUtc $restoreDeadline -CommandTimeoutSeconds 600
    Assert-HeartbeatHealthyAndWithinDeadline -HeartbeatHandle $hbHandle -DeadlineUtc $restoreDeadline

    Invoke-LeaseTransition -TargetUri $env:RESTORE_TEST_URI -LeaseId $leaseId -DbName $tempDb -BackupId $backupId -FromStates @("verifying") -ToState "completed"
    Invoke-GuardedTempDbDrop -TargetUri $env:RESTORE_TEST_URI -LeaseId $leaseId -TempDbName $tempDb -BackupId $backupId -AllowedStates @("completed")
    $restoreSucceeded = $true
} catch {
    $restoreError = $_
    $restoreSucceeded = $false
} finally {
    Remove-Item Env:_AURELIA_VERIFIED_RESTORE_URI -ErrorAction SilentlyContinue
    Remove-Item Env:_AURELIA_EXPECTED_INV -ErrorAction SilentlyContinue
    try {
        Stop-RestoreHeartbeatJob -HeartbeatHandle $hbHandle
    } catch {
        $cleanupErrors.Add("Heartbeat shutdown failure: $($_.Exception.Message)")
    }
    foreach ($sensitive in @($tmpRestoreConfig, $decArchive, $encArchive, $manifestPath, $manifestSigPath, $completePath)) {
        try {
            if ($sensitive -and (Test-Path $sensitive)) { Remove-Item -Path $sensitive -Force -ErrorAction Stop }
        } catch {
            $cleanupErrors.Add("Local cleanup failure for '$sensitive': $($_.Exception.Message)")
        }
    }
    try {
        if ($workDir -and (Test-Path $workDir)) { Remove-Item -Path $workDir -Force -Recurse -ErrorAction Stop }
    } catch {
        $cleanupErrors.Add("Local cleanup failure for directory '$workDir': $($_.Exception.Message)")
    }
    if ($leaseCreated -and -not $restoreSucceeded) {
        $targetRevalidated = $false
        try {
            Assert-IsolatedRestoreTarget -TargetUri $env:RESTORE_TEST_URI -TempDbName $tempDb
            $targetRevalidated = $true
        } catch {
            $cleanupErrors.Add("Restore target re-validation failed for '$tempDb': $($_.Exception.Message)")
        }
        if ($targetRevalidated) {
            $failedTransitionOk = $false
            try {
                Invoke-LeaseTransition -TargetUri $env:RESTORE_TEST_URI -LeaseId $leaseId -DbName $tempDb -BackupId $backupId -FromStates @("active","verifying") -ToState "failed"
                $failedTransitionOk = $true
            } catch {
                $cleanupErrors.Add("Lease transition to 'failed' failed for '$tempDb': $($_.Exception.Message)")
            }
            if ($failedTransitionOk) {
                try {
                    Invoke-GuardedTempDbDrop -TargetUri $env:RESTORE_TEST_URI -LeaseId $leaseId -TempDbName $tempDb -BackupId $backupId -AllowedStates @("failed")
                } catch {
                    $cleanupErrors.Add("Guarded temp DB drop failed for '$tempDb': $($_.Exception.Message)")
                }
            }
        }
    }
    if ($restoreError -or $cleanupErrors.Count -gt 0) {
        $restoreSucceeded = $false
        $parts = [System.Collections.Generic.List[string]]::new()
        if ($restoreError) { $parts.Add("Restore failure: $($restoreError.Exception.Message)") }
        if ($cleanupErrors.Count -gt 0) { $parts.Add("Cleanup failures: $($cleanupErrors -join ' | ')") }
        throw ($parts -join " || ")
    }
}
```

### Complete Hourly Lease Reaper (`Invoke-RestoreLeaseReaper`)
```powershell
function Invoke-RestoreLeaseReaper {
    param([Parameter(Mandatory)][string]$TargetUri)
    $ErrorActionPreference = "Stop"
    Assert-IsolatedRestoreClusterHost -TargetUri $TargetUri

    function Test-ValidLeaseIdentity {
        param($Entry)
        return (
            $Entry -and
            $Entry.leaseId -and ($Entry.leaseId -match $LEASE_ID_REGEX) -and
            $Entry.dbName -and ($Entry.dbName -match $TEMP_DB_REGEX) -and
            $Entry.backupId -and ($Entry.backupId -match $BACKUP_ID_REGEX) -and
            $Entry.targetHost -and ($Entry.targetHost -eq $TRUSTED_RESTORE_TEST_ATLAS_HOST)
        )
    }

    $reaperErrors = @()
    $env:_AURELIA_VERIFIED_RESTORE_URI = $TargetUri
    $env:_AURELIA_LEASE_ID_REGEX      = $LEASE_ID_REGEX
    $env:_AURELIA_TEMP_DB_REGEX       = $TEMP_DB_REGEX
    $env:_AURELIA_BACKUP_ID_REGEX     = $BACKUP_ID_REGEX
    try {
        # 1. Atomically transition stale active/verifying leases with exact identity filter (regexes via env)
        while ($true) {
            $claimOut = & mongosh --nodb --quiet --eval "
              const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
              const col = conn.getSiblingDB('aurelia_restore_control').getCollection('restore_leases');
              const now = new Date();
              const hbCutoff = new Date(now.getTime() - 15 * 60 * 1000);
              const maxCutoff = new Date(now.getTime() - 120 * 60 * 1000);
              const doc = col.findOneAndUpdate(
                {
                  state: { `$in: ['active','verifying'] },
                  targetHost: '$TRUSTED_RESTORE_TEST_ATLAS_HOST',
                  leaseId: { `$regex: process.env._AURELIA_LEASE_ID_REGEX },
                  dbName: { `$regex: process.env._AURELIA_TEMP_DB_REGEX },
                  backupId: { `$regex: process.env._AURELIA_BACKUP_ID_REGEX },
                  `$or: [{ lastHeartbeatAtUtc: { `$lt: hbCutoff } }, { createdAtUtc: { `$lt: maxCutoff } }]
                },
                { `$set: { state: 'abandoned', abandonedReason: 'heartbeat_timeout_or_max_age', updatedAtUtc: now }, `$inc: { leaseVersion: 1 } },
                { returnDocument: 'after' }
              );
              print(doc ? JSON.stringify({ leaseId: doc.leaseId, dbName: doc.dbName, backupId: doc.backupId, targetHost: doc.targetHost }) : 'DONE');
            "
            if ($LASTEXITCODE -ne 0) { throw "Reaper atomic stale transition failed (exit $LASTEXITCODE)." }
            $claimLine = ($claimOut | Select-Object -Last 1)
            if ($claimLine -eq "DONE") { break }
            $claimed = $claimLine | ConvertFrom-Json
            if (-not (Test-ValidLeaseIdentity -Entry $claimed)) {
                $reaperErrors += "ALERT: Rejected malformed stale lease identity returned by reaper transition."
                continue
            }
            Write-Warning "ALERT: Stale restore lease '$($claimed.leaseId)' ('$($claimed.dbName)', backup '$($claimed.backupId)') atomically marked 'abandoned'."
        }

        # Alert on any stale active/verifying records that failed identity validation
        $malformedStaleJson = & mongosh --nodb --quiet --eval "
          const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
          const col = conn.getSiblingDB('aurelia_restore_control').getCollection('restore_leases');
          const now = new Date();
          const hbCutoff = new Date(now.getTime() - 15 * 60 * 1000);
          const maxCutoff = new Date(now.getTime() - 120 * 60 * 1000);
          const bad = col.find({
            state: { `$in: ['active','verifying'] },
            `$or: [{ lastHeartbeatAtUtc: { `$lt: hbCutoff } }, { createdAtUtc: { `$lt: maxCutoff } }]
          }).toArray();
          print(JSON.stringify(bad.map(d => ({ _id: String(d._id), leaseId: d.leaseId || null, dbName: d.dbName || null, backupId: d.backupId || null, targetHost: d.targetHost || null }))));
        "
        if ($LASTEXITCODE -ne 0) { throw "Reaper failed checking malformed stale leases (exit $LASTEXITCODE)." }
        foreach ($badEntry in ($malformedStaleJson | ConvertFrom-Json)) {
            $reaperErrors += "ALERT: Malformed/mismatched stale lease record '_id=$($badEntry._id)' rejected (leaseId='$($badEntry.leaseId)', dbName='$($badEntry.dbName)', targetHost='$($badEntry.targetHost)')."
        }

        # 2. Reconcile stuck 'deleting' leases (> 15m old) with strict identity validation
        $stuckJson = & mongosh --nodb --quiet --eval "
          const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
          const col = conn.getSiblingDB('aurelia_restore_control').getCollection('restore_leases');
          const cutoff = new Date(Date.now() - 15 * 60 * 1000);
          const stuck = col.find({ state: 'deleting', claimedAtUtc: { `$lt: cutoff } }).toArray();
          const dbs = conn.getSiblingDB('admin').adminCommand({ listDatabases: 1 }).databases.map(d => d.name);
          print(JSON.stringify(stuck.map(s => ({ leaseId: s.leaseId || null, dbName: s.dbName || null, backupId: s.backupId || null, targetHost: s.targetHost || null, claimOwner: s.claimOwner || '', exists: s.dbName ? dbs.includes(s.dbName) : false }))));
        "
        if ($LASTEXITCODE -ne 0) { throw "Reaper failed querying stuck 'deleting' leases (exit $LASTEXITCODE)." }
        foreach ($entry in ($stuckJson | ConvertFrom-Json)) {
            if (-not (Test-ValidLeaseIdentity -Entry $entry)) {
                $reaperErrors += "ALERT: Rejected malformed/mismatched stuck 'deleting' lease record (leaseId='$($entry.leaseId)', dbName='$($entry.dbName)', targetHost='$($entry.targetHost)')."
                continue
            }
            if (-not $entry.exists) {
                try {
                    Invoke-LeaseTransition -TargetUri $TargetUri -LeaseId $entry.leaseId -DbName $entry.dbName -BackupId $entry.backupId -FromStates @("deleting") -ToState "deleted" -ClaimOwner $entry.claimOwner
                } catch {
                    $reaperErrors += "Failed reconciling already-dropped '$($entry.dbName)': $_"
                }
            } else {
                $reaperErrors += "ALERT: Lease '$($entry.leaseId)' ('$($entry.dbName)') stuck in 'deleting' and DB still exists - operator intervention required."
            }
        }

        # 3. Drop expired completed / failed / abandoned leases with strict identity validation
        $expiredJson = & mongosh --nodb --quiet --eval "
          const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
          const col = conn.getSiblingDB('aurelia_restore_control').getCollection('restore_leases');
          const expired = col.find({
            state: { `$in: ['completed','failed','abandoned'] },
            expiresAtUtc: { `$lte: new Date() }
          }).toArray();
          print(JSON.stringify(expired.map(d => ({ leaseId: d.leaseId || null, dbName: d.dbName || null, backupId: d.backupId || null, targetHost: d.targetHost || null }))));
        "
        if ($LASTEXITCODE -ne 0) { throw "Reaper failed querying expired leases (exit $LASTEXITCODE)." }
        foreach ($item in ($expiredJson | ConvertFrom-Json)) {
            if (-not (Test-ValidLeaseIdentity -Entry $item)) {
                $reaperErrors += "ALERT: Rejected malformed/mismatched expired lease record (leaseId='$($item.leaseId)', dbName='$($item.dbName)', targetHost='$($item.targetHost)')."
                continue
            }
            Write-Warning "ALERT: Dropping overdue verification database '$($item.dbName)' (lease '$($item.leaseId)')."
            try {
                Invoke-GuardedTempDbDrop -TargetUri $TargetUri -LeaseId $item.leaseId -TempDbName $item.dbName -BackupId $item.backupId -AllowedStates @("completed","failed","abandoned")
            } catch {
                $reaperErrors += "Overdue drop failed for '$($item.dbName)': $_"
            }
        }

        # 4. Purge 'deleted' lease records past their 30-day audit retention (never touches active/verifying/deleting)
        $deletedExpiredJson = & mongosh --nodb --quiet --eval "
          const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
          const col = conn.getSiblingDB('aurelia_restore_control').getCollection('restore_leases');
          const oldDeleted = col.find({
            state: 'deleted',
            deletedExpireAtUtc: { `$lte: new Date() }
          }).toArray();
          print(JSON.stringify(oldDeleted.map(d => ({ leaseId: d.leaseId || null, dbName: d.dbName || null, backupId: d.backupId || null, targetHost: d.targetHost || null }))));
        "
        if ($LASTEXITCODE -ne 0) { throw "Reaper failed querying expired 'deleted' leases (exit $LASTEXITCODE)." }
        foreach ($delItem in ($deletedExpiredJson | ConvertFrom-Json)) {
            if (-not (Test-ValidLeaseIdentity -Entry $delItem)) {
                $reaperErrors += "ALERT: Rejected malformed/mismatched expired 'deleted' lease record (leaseId='$($delItem.leaseId)', dbName='$($delItem.dbName)', targetHost='$($delItem.targetHost)')."
                continue
            }
            $purgeOut = & mongosh --nodb --quiet --eval "
              const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
              const col = conn.getSiblingDB('aurelia_restore_control').getCollection('restore_leases');
              const res = col.deleteOne({
                leaseId: '$($delItem.leaseId)', dbName: '$($delItem.dbName)', backupId: '$($delItem.backupId)',
                targetHost: '$TRUSTED_RESTORE_TEST_ATLAS_HOST', state: 'deleted',
                deletedExpireAtUtc: { `$lte: new Date() }
              });
              print(res.deletedCount === 1 ? 'PURGED' : 'SKIPPED');
            "
            if ($LASTEXITCODE -ne 0) {
                $reaperErrors += "Failed purging expired 'deleted' lease '$($delItem.leaseId)' (exit $LASTEXITCODE)."
            }
        }

        if ($reaperErrors.Count -gt 0) { throw "REAPER ALERT: $($reaperErrors -join ' | ')" }

        & mongosh --nodb --quiet --eval "
          const conn = connect(process.env._AURELIA_VERIFIED_RESTORE_URI);
          conn.getSiblingDB('aurelia_restore_control').getCollection('reaper_heartbeat').updateOne(
            { key: 'global' },
            { `$set: { lastRunAtUtc: new Date() } },
            { upsert: true }
          );
        "
        if ($LASTEXITCODE -ne 0) { throw "Failed updating reaper_heartbeat (exit $LASTEXITCODE)." }
    } finally {
        Remove-Item Env:_AURELIA_VERIFIED_RESTORE_URI -ErrorAction SilentlyContinue
        Remove-Item Env:_AURELIA_LEASE_ID_REGEX -ErrorAction SilentlyContinue
        Remove-Item Env:_AURELIA_TEMP_DB_REGEX -ErrorAction SilentlyContinue
        Remove-Item Env:_AURELIA_BACKUP_ID_REGEX -ErrorAction SilentlyContinue
    }
}
```

---

## 5. Monitoring & Failure Alerts

- Configure MongoDB Atlas Backup Alerts (`Backup snapshot failed`, `Oplog/PITR behind`, `Cluster storage >= 80%`) to notify engineering channels.
- Alert immediately on `reaper_heartbeat.lastRunAtUtc > 90m`, `abandoned` or `deleting` leases, overdue drops, or any `CRITICAL CLEANUP FAILURE` / `CRITICAL ORPHAN CLEANUP FAILURE` / `CRITICAL IDENTITY ALERT`.
- **`deleted` Lease Retention Policy (Review 15):** Transitioning a lease to `state: 'deleted'` sets `deletedExpireAtUtc` to 30 days in the future for post-restore auditability. Step 4 of `Invoke-RestoreLeaseReaper` purges only `state: 'deleted'` records past `deletedExpireAtUtc` after strict identity validation (never touching `active`, `verifying`, or unresolved `deleting` leases). Operators may optionally add a MongoDB partial TTL index on `aurelia_restore_control.restore_leases`: `{ deletedExpireAtUtc: 1 }` with `{ expireAfterSeconds: 0, partialFilterExpression: { state: 'deleted' } }`.
