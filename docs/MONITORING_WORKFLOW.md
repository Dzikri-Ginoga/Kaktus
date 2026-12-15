## Monitoring Chain Workflow

Monitoring reporting system manages multi-attempt room cleanliness verification via chains. Worker submits report; AI analyzes; result determines chain outcome.

### Core Concepts

**Chain**: One root report + zero or more retry attempts, identified by root `parentReportId = null`.

**Attempt**: Individual report with `attemptNumber` (1, 2, 3...). Root has `attemptNumber = 1`. Each retry increments.

**Pending**: Report saved with `aiProcessed = false`. Holds attempt number but not counted toward effective limit. Partial unique index ensures one pending per chain (by root ID). Next report cannot reuse pending's attempt number.

**Effective Max**: `MAX_ATTEMPTS (3) + extraAttempts`. Admin can increment `extraAttempts` during reopen to allow more attempts beyond base 3.

**Chain Status**:

- `IN_PROGRESS`: accepting retries
- `FINALIZED_CLEAN`: AI detected CLEAN; chain settled
- `ESCALATED`: max attempts or AI failures exceeded; needs admin review
- `LEGACY_CLOSED`: old report migrated pre-retry-system; read-only

**Escalation Reason** (when status = ESCALATED):

- `MAX_ATTEMPTS_REACHED`: final attempt was MESSY
- `NEEDS_ADMIN_REVIEW`: final attempt was MERAGUKAN
- `AI_FAILURE_LIMIT`: 5+ AI classification failures

### Workflow

1. **Worker submits initial report**
   - Form: 5 condition checkboxes, before/after photos, manual/QR token
   - Validation: photo ownership, QR scope, shift assignment, geofence (if enabled)
   - Save: `attemptNumber = 1`, `parentReportId = null`, `aiProcessed = false` (pending)

2. **AI Classification** (async or sync via endpoint)
   - Input: photo ID
   - Output: status (CLEAN | MESSY | MERAGUKAN), probMessy (0.0–1.0), modelName
   - On success: update report `aiStatus`, `aiProcessed = true`
   - On failure: increment `aiFailureCount`; if ≥5, escalate entire chain to ESCALATED/AI_FAILURE_LIMIT

3. **Outcome Decision** (`decideChainOutcome`)
   - If `aiStatus = CLEAN`: chain finalized CLEAN
   - Else if `attemptNumber ≥ effectiveMax`: escalate with reason (MAX_ATTEMPTS_REACHED or NEEDS_ADMIN_REVIEW)
   - Else: remain IN_PROGRESS, allow retry

4. **Worker retries** (if canRetry = true)
   - Load active chain: `getActiveWorkerChainForRoom(workerId, roomId)` filters room (not worker) for active chain
   - Auth: verify worker assigned to room via shift + schedule check
   - New report: `attemptNumber = lastProcessed.attemptNumber + 1`, `parentReportId = rootId`
   - Pending check: reject if any report in chain has `aiProcessed = false` (one pending per chain)
   - Attempt limit: reject if `attemptNumber > effectiveMax`

5. **Admin reopen** (from ESCALATED or FINALIZED_CLEAN)
   - Input: chainId, reason (required)
   - Logic:
     - Find root
     - If `lastProcessedAttempt ≥ effectiveMax`: increment `extraAttempts` (+1)
     - Else: leave as-is (not yet at limit; just re-enabling attempts)
     - Update all chain reports: `chainStatus = IN_PROGRESS`, clear finalizedAt/escalationReason/adminOverride*
     - Log: MonitoringChainEvent type=REOPENED
   - Worker can retry from reopened chain

6. **Admin force-finalize** (from IN_PROGRESS or ESCALATED)
   - Input: chainId, reason (required)
   - Rejects LEGACY_CLOSED
   - Update all chain: `chainStatus = FINALIZED_CLEAN`, set adminOverride* fields
   - Log: MonitoringChainEvent type=FORCE_FINALIZED

### Authorization

**Worker**:

- Can only create report for room if shift assigned + schedule valid (checked via `resolveRoomAccess`)
- Can only retry own active chain (but multi-worker chains: any assigned worker can retry)
- Cannot reopen, force-finalize, or access admin data

**Admin**:

- Can view all chains + attempts
- Can force-finalize (any status except LEGACY_CLOSED)
- Can reopen (any ESCALATED or FINALIZED_CLEAN, not IN_PROGRESS)
- Cannot undo chain outcome once recorded; use reopen instead

### Database Indices

- `(parentReportId, attemptNumber)`: unique within chain (prevents duplicate attempt numbers)
- `(COALESCE(parentReportId, id)) WHERE aiProcessed = false`: partial unique; one pending per chain
- `(rootReportId, createdAt)`: MonitoringChainEvent audit trail
- `(roomId, chainStatus)`: active chain lookup per room
- `(chainStatus)`: admin filtering

### Testing

Unit tests: `monitoring-chain-integration.test.ts` uses mock DB to verify:

- Root normalization
- Authorization (assigned vs unassigned)
- Pending blocking retry
- Attempt limit enforcement
- LEGACY_CLOSED rejection for reopen/force-finalize
- Extra attempts added/not-added logic

Integration tests (requires real DB): full flow with photo hashing, AI mock, transaction safety.

### Migration Notes

Old reports pre-migration (before 2026-12-14) backfilled:

- CLEAN → FINALIZED_CLEAN
- MESSY/MERAGUKAN → LEGACY_CLOSED
- NULL aiStatus → LEGACY_CLOSED
- All old: `aiProcessed = true`, `attemptNumber = 1`, `parentReportId = null`

LEGACY_CLOSED reports cannot be reopened or force-finalized. Admin must archive or manually review if needed.
