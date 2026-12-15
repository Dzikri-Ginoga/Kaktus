## Monitoring Manual Test Checklist

**Environment**: Worker mobile app + admin web panel.
**Prerequisites**: Worker account assigned to test room + shift, admin account, QR token for room.

---

### Scenario 1: CLEAN Direct

- [ ] Worker scans QR → monitoring form
- [ ] Fill all 5 dropdowns as "bersih"/"rapi"/"normal"/"dingin"/"segar"
- [ ] Upload before + after photos
- [ ] Submit
- [ ] AI processes → detects CLEAN
- [ ] Alert: green "Ruangan sudah bersih"
- [ ] Admin panel: row shows chainStatus badge "Selesai Bersih"
- [ ] No retry option

---

### Scenario 2: MESSY → Retry → CLEAN

- [ ] Worker form: set Bersih=kotor (MESSY)
- [ ] Submit → AI detects MESSY
- [ ] Alert: red "terdeteksi berantakan", shows attempt 1/3
- [ ] "Bersihkan lagi" button active
- [ ] Click retry → load active chain, same room
- [ ] Form pre-populated with room name + previous attempt history
- [ ] Fill all 5 as clean, upload new photos
- [ ] Submit → AI detects CLEAN
- [ ] Alert: green "Ruangan sudah bersih"
- [ ] AttemptHistory shows both attempts
- [ ] Admin: chain badge "Selesai Bersih"

---

### Scenario 3: MESSY 3x → ESCALATED

- [ ] Submit MESSY (attempt 1) → alert retry enabled
- [ ] Retry MESSY (attempt 2) → alert retry enabled, "2/3 percobaan tersisa"
- [ ] Retry MESSY (attempt 3) → AI detects MESSY at max
- [ ] Alert: red "Batas percobaan tercapai", escalationReason = MAX_ATTEMPTS_REACHED
- [ ] No retry button
- [ ] Admin: badge "Eskalasi" red
- [ ] Admin clicks "Reopen" → dialog requires reason
- [ ] Enter reason → chain back IN_PROGRESS, extraAttempts incremented to 1
- [ ] Worker can now retry (attempt 4/4)

---

### Scenario 4: MERAGUKAN at Final Attempt

- [ ] Submit MERAGUKAN (attempt 1) → retry enabled
- [ ] Submit MERAGUKAN (attempt 2) → retry enabled
- [ ] Submit MERAGUKAN (attempt 3, final) → AI detects MERAGUKAN at max
- [ ] Alert: red "Perlu tinjauan admin", escalationReason = NEEDS_ADMIN_REVIEW
- [ ] Admin: "Eskalasi" badge

---

### Scenario 5: AI Fail 5x → AI_FAILURE_LIMIT

- [ ] (Requires mocking AI endpoint to fail 5x in a row)
- [ ] Submit photo → AI fails (attempt 1 pending)
- [ ] "Analisis ulang" button appears
- [ ] Click → retry analysis (still attempt 1 pending)
- [ ] Repeat until 5 failures
- [ ] After 5th: entire chain escalated to ESCALATED/AI_FAILURE_LIMIT
- [ ] Alert: red "Analisis AI gagal berulang kali"
- [ ] Admin can reopen to reset AI count or force-finalize

---

### Scenario 6: AI Fail Then Success

- [ ] Submit → AI fails (attempt 1 pending, aiProcessed=false)
- [ ] Alert: "Analisis AI gagal" + "Analisis ulang" button
- [ ] Don't navigate away
- [ ] Click "Analisis ulang" → retries AI without new photo
- [ ] AI succeeds → attempt marked aiProcessed=true, outcome decided
- [ ] Alert updates to reflect outcome (CLEAN/retry/escalate)

---

### Scenario 7: Upload New While Pending Exists

- [ ] Submit photo 1 → AI fails (attempt 1 pending, aiProcessed=false)
- [ ] Go back to form
- [ ] Try upload new photo
- [ ] Should show error: "Foto sudah tersimpan. Gunakan Analisis ulang"
- [ ] Confirm cannot bypass pending with new upload

---

### Scenario 8: Refresh Mid-Chain

- [ ] Submit MESSY (attempt 1) → alert retry enabled
- [ ] Close browser tab / refresh page during form
- [ ] Revisit `/worker/monitoring?token=...` → form reloads
- [ ] Previous chain still active (parentReportId set)
- [ ] Attempt history preserved
- [ ] Can retry from same chain

---

### Scenario 9: Multi-Worker Chain (Worker 2 Continues)

- [ ] Worker 1 assigned to room R1, shifts M–F
- [ ] Worker 2 assigned to room R1, shifts M–F
- [ ] Worker 1 submits → attempt 1 MESSY
- [ ] Worker 2 scans same QR → active chain loaded
- [ ] Form shows: "Ruangan: R1", previous attempt by Worker 1 visible
- [ ] Worker 2 retries → attempt 2 assigned to Worker 2
- [ ] Admin: retryAttempts shows both workers

---

### Scenario 10: Unassigned Worker Rejected

- [ ] Worker 3 (not assigned to room R1) scans R1 QR
- [ ] Error: "QR tidak dikenal" or "Akses worker diperlukan" or shift mismatch
- [ ] Cannot proceed
- [ ] (Or if no shift check: load form but validation fails at submit)

---

### Scenario 11: Double-Tap Submit Button

- [ ] Form filled, before/after photos uploaded
- [ ] Network slow
- [ ] User taps submit twice rapidly
- [ ] Only one report created (idempotent via photo hash duplicate check or pending index)
- [ ] No duplicate attempt in DB

---

### Scenario 12: Admin Force-Finalize

- [ ] Chain status: ESCALATED
- [ ] Admin clicks "Force Finalize" action
- [ ] Dialog: reason field required
- [ ] Enter reason → submit
- [ ] Chain status changes to FINALIZED_CLEAN
- [ ] adminOverrideBy, adminOverrideAt, adminOverrideReason populated
- [ ] MonitoringChainEvent logged: type=FORCE_FINALIZED
- [ ] Worker cannot retry (chain finalized)

---

### Scenario 13: Admin Reopen

- [ ] Chain status: FINALIZED_CLEAN (by admin force) or ESCALATED
- [ ] Admin clicks "Reopen" action (if implemented; else skip)
- [ ] Dialog: reason required
- [ ] Enter reason → submit
- [ ] Chain: chainStatus → IN_PROGRESS, clear finalizedAt/escalationReason/adminOverride*
- [ ] extraAttempts incremented if at limit, else left as-is
- [ ] MonitoringChainEvent logged: type=REOPENED
- [ ] Worker can retry

---

### Scenario 14: Filter Admin Table by Chain Status

- [ ] Admin panel: `/admin/monitoring`
- [ ] Filters: "Semua", "Belum Diverifikasi", ..., "Sedang Diproses", "Selesai Bersih", "Eskalasi", "Data Lama"
- [ ] Click "Sedang Diproses" → table shows only IN_PROGRESS chains
- [ ] Click "Selesai Bersih" → shows FINALIZED_CLEAN
- [ ] Click "Eskalasi" → shows ESCALATED
- [ ] Click "Data Lama" → shows LEGACY_CLOSED (pre-migration reports)

---

### Scenario 15: Admin Month + Status Filter Combination

- [ ] Select month "2026-12", status "Selesai Bersih"
- [ ] Table shows only FINALIZED_CLEAN chains created in Dec 2026
- [ ] Switch month to "2026-11" → table updates (or shows no results if month not in DB)
- [ ] Pagination: "Menampilkan X dari Y laporan"

---

### Sign-Off

- [ ] All scenarios pass
- [ ] No console errors
- [ ] DB state consistent (no orphaned pending reports)
- [ ] Admin audit trail shows all chain events
