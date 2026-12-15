## Rencana Desain Tahap 4 - Fase Tersisa

### Ringkas Status Saat Ini

Tahap 4 sudah mencakup:

- ✓ Schema + SQL migration (dengan backfill LEGACY_CLOSED)
- ✓ Server actions: `forceFinalizeMonitoringChainAction`, `reopenMonitoringChainAction`
- ✓ Event logging: `MonitoringChainEvent` created table + relasi
- ✓ Query: filter chain status di `getAdminMonitoringReports`
- ✓ Admin table UI: badge status chain + kolom baru (tidak expand)
- ✗ Dialog UI + expand timeline + badge detail

---

### Fase Tersisa: Dialog + Timeline + Badge Detail

#### 1. Dialog Force-Finalize (`MonitoringForceFinalize Dialog`)

**File baru**: `apps/web/src/features/admin/components/MonitoringForceFinalize Dialog.tsx`

**Props**:

```typescript
{
  chainId: string;
  currentStatus: ChainStatus;
  onSuccess?: () => void;
  onCancel?: () => void;
}
```

**Render**:

- Dialog/modal title: "Force Finalize Chain"
- Textarea: alasan (required, min 5 char)
- Buttons: Cancel, Force Finalize (disabled if alasan kosong)
- On submit: panggil `forceFinalizeMonitoringChainAction(chainId, reason)`
- On success: close, revalidate table, show toast "Chain diselesaikan"
- On error: show error message di dialog

**Trigger**: button di table row (atau expand row) → "Force Finalize"

---

#### 2. Dialog Reopen (`MonitoringReopenDialog.tsx`)

**File baru**: `apps/web/src/features/admin/components/MonitoringReopenDialog.tsx`

**Props**:

```typescript
{
  chainId: string;
  currentStatus: ChainStatus;
  attemptNumber?: number;
  effectiveMax?: number;
  onSuccess?: () => void;
  onCancel?: () => void;
}
```

**Render**:

- Title: "Reopen Chain"
- Info text: "Alasan untuk membuka kembali percobaan" + optional "Percobaan akan ditambah ({{ attemptNumber }} → {{ effectiveMax + 1 }})" jika di limit
- Textarea: alasan (required)
- Buttons: Cancel, Reopen
- On submit: panggil `reopenMonitoringChainAction(chainId, reason)`
- On success: close, revalidate, toast

**Trigger**: button di table row → "Reopen"

**Validasi**:

- Reject jika status = IN_PROGRESS (already open)
- Reject jika status = LEGACY_CLOSED

---

#### 3. Expand Timeline (`MonitoringChainTimelineExpand.tsx`)

**File baru**: `apps/web/src/features/admin/components/MonitoringChainTimelineExpand.tsx`

**Props**:

```typescript
{
  chainId: string;
  expanded: boolean;
  onToggle?: () => void;
}
```

**Fetch**:

- Call `getMonitoringChainDetails(chainId)` on expand
- Returns root + all retryAttempts with photos, AI results, timestamps

**Render** (vertical timeline):

```
Attempt 1 | 2026-12-10 14:30 | Worker A | MESSY (67%) | [Photo]
Attempt 2 | 2026-12-10 15:45 | Worker A | MESSY (71%) | [Photo]
Attempt 3 | 2026-12-10 16:20 | Worker B | CLEAN       | [Photo]
  ↓ FINALIZED_CLEAN
  Force Finalized at 2026-12-10 17:00 by Admin X (Reason: "...")
```

**UI per attempt**:

- Attempt # + timestamp (Jakarta time)
- Worker name (can differ per retry)
- AI status badge + prob messy %
- Photo thumbnail + link to full photo
- Reopen/Force Finalize buttons (if not finalized)

**Events row** (at bottom of timeline):

- "Chain opened: reason"
- "Force finalized: reason"
- "Reopened: reason"

---

#### 4. Badge Jumlah Percobaan (`AttemptsCountBadge.tsx`)

**File baru**: `apps/web/src/features/admin/components/AttemptsCountBadge.tsx`

**Props**:

```typescript
{
  attemptCount: number;
  extraAttempts: number;
  maxAttempts: number;
}
```

**Render**:

- Badge: `{{ attemptCount }}/{{ maxAttempts + extraAttempts }}`
- Color: gray jika < max, orange jika = max

**Usage**: di tabel row (kolom baru atau di badge status)

---

#### 5. Badge CLEAN AI vs Override Admin

**Component**: enhance existing badge logic di table row

**Props**: `r.chainStatus`, `r.aiStatus`, `r.adminOverrideBy`, `r.adminOverrideAt`

**Render**:

- `chainStatus = FINALIZED_CLEAN` + `aiStatus = CLEAN`: green "✓ CLEAN (AI)"
- `chainStatus = FINALIZED_CLEAN` + `aiStatus !== CLEAN` + `adminOverrideBy`: orange "✓ CLEAN (Override)"
- `chainStatus = ESCALATED`: red "⚠ Eskalasi"
- `chainStatus = LEGACY_CLOSED`: gray "Data Lama"
- `chainStatus = IN_PROGRESS`: blue "⟳ Diproses"

---

### File yang Akan Disentuh

| File                   | Perubahan                                                                 |
| ---------------------- | ------------------------------------------------------------------------- |
| `AdminRecordsPage.tsx` | Impor dialog, state expand, render expand trigger                         |
| `AdminActions.tsx`     | Pindahkan dialog components ke files terpisah (refactor)                  |
| Dialogs                | 2 file baru: `MonitoringFinalizeDialog.tsx`, `MonitoringReopenDialog.tsx` |
| Timeline               | 1 file baru: `MonitoringChainTimelineExpand.tsx`                          |
| Badge                  | 1 file baru: `AttemptsCountBadge.tsx` (atau inline di table)              |
| `admin-queries.ts`     | Confirm `getMonitoringChainDetails` sudah ada                             |

---

### Test Mock yang Akan Ditulis

**File**: `tests/monitoring-chain-integration-admin.test.ts` (baru atau extend existing)

**Cases**:

1. Force-finalize: reject LEGACY_CLOSED ✓
2. Force-finalize: reject non-admin ✓
3. Force-finalize: accept ESCALATED/IN_PROGRESS, log event ✓
4. Reopen: reject IN_PROGRESS ✓
5. Reopen: reject LEGACY_CLOSED ✓
6. Reopen: reject non-admin ✓
7. Reopen: accept ESCALATED, increment extraAttempts if at limit ✓
8. Reopen: not increment extraAttempts if below limit ✓
9. Event logging: force-finalize creates MonitoringChainEvent type=FORCE_FINALIZED ✓
10. Event logging: reopen creates MonitoringChainEvent type=REOPENED ✓

---

### Urutan Implementasi

1. Extend mock test → verify server actions (no DB)
2. Dialog components (simple form + action call)
3. Timeline expand component (fetch + render)
4. Badge detail refinement
5. AdminRecordsPage integration (wire dialogs + expand)
6. End-to-end test dengan real DB (setelah migration apply)

---

### Risiko & Catatan

- Expand timeline + modal dialog dapat menambah kompleksitas state di AdminRecordsPage (consider: client component untuk table rows)
- Photo fetch bisa lambat; pertimbangkan lazy load atau thumbnail preview
- Event timeline memerlukan query yang mengembalikan `chainEvents` relation (sudah ada di schema)
