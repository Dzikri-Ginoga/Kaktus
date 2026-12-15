# Jawaban Poin 3, 4, 5: Test DB, Test Failure Analysis, Catatan 91 Pass

---

## 3. Test DB: DATABASE_URL dan Migration Script

**DATABASE_URL yang Digunakan Test:**

```
DATABASE_URL_TEST=postgresql://kaktus_admin:***@localhost:5433/kaktus_coffee_db_test?schema=public
```

**Mekanisme Test Environment:**

- File: `apps/web/tests/helpers/test-env.ts`
- Baca `DATABASE_URL_TEST` dari env var atau `.env`
- Validasi:
  - Host harus lokal (`localhost`, `127.0.0.1`, `::1`)
  - Database name harus mengandung substring `"test"` (case-insensitive)
- Override `process.env.DATABASE_URL` dengan `DATABASE_URL_TEST` sebelum import Prisma client
- **Dijamin bukan DB utama** karena validation guard lines 31-36

**Script Migrate Test DB:**

```bash
# Generate Prisma client
npx prisma generate

# Apply migrations to test DB
DATABASE_URL=$DATABASE_URL_TEST npx prisma migrate deploy

# Atau via Prisma migrate dev (interactive)
DATABASE_URL=$DATABASE_URL_TEST npx prisma migrate dev
```

**Catatan**: Test DB saat ini belum migrasi:

- Missing: `attemptNumber`, `parentReportId`, `chainStatus`, dll (retry-chain migration)
- Missing: `fnbSubtotal` (F&B migration 20261212163159)

---

## 4. Analisis Test Failure #5, #6, #7 (Berdasarkan Error Message)

### Test #5: `reservation-flow.test.ts:274` — Hold Expiry Race Condition

**Error Message:**

```
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:

false !== true

    at TestContext.<anonymous> (reservation-flow.test.ts:274:14)
```

**Code Context (line 274):**

```typescript
if (rejected[0]?.status === "rejected") {
  assert.equal(isOverlapError(rejected[0].reason), true);
}
```

**Alasan Gagal:**
Test mengharapkan satu dari dua booking paralel ditolak karena overlap (`isOverlapError` return `true`), tetapi `rejected[0].reason` tidak match overlap error pattern.

**Root Cause (Spekulasi dari Kode):**

- Line 263-266: `Promise.allSettled([attemptBooking("A", [r1, r2]), attemptBooking("B", [r2])])` mencoba booking bersamaan pada room r2
- Line 271-272: Expect 1 fulfilled, 1 rejected
- **Kemungkinan**: kedua booking sukses (tidak overlap karena hold belum di-enforce), atau rejected karena alasan lain (bukan overlap)
- Fixture issue: test DB state mungkin sudah ada booking lain yang belum di-cleanup dari test sebelumnya

**Konfirmasi**: Perlu cek `isOverlapError` function dan pastikan exclusion constraint atau booking validation logic berjalan.

---

### Test #6: `voucher-booking-core-simple.test.ts:70` — Room Combination Invalid

**Error Message:**

```
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:

false !== true

    at TestContext.<anonymous> (voucher-booking-core-simple.test.ts:70:10)
```

**Code Context (line 70):**

```typescript
assert.equal(r.success, true);
```

**Preceding Code (line 54-67):**

```typescript
const r = await createBookingCore(
  {
    date: tomorrowDate(),
    startHour: 10,
    durationHours: 2,
    roomIds: [room.id], // Single room
    guestName: "Guest Test",
    guestPhone: "081234567890",
    addons: [],
    redemptionId: v.id,
  },
  user.id,
  db,
);

if (!r.success) console.log("Error:", r.error);
```

**Alasan Gagal:**
`createBookingCore` returned `{ success: false, error: "..." }`. Test log seharusnya print error message via line 69.

**Root Cause (Spekulasi dari Schema):**

- Validation error: "Kombinasi ruangan tidak valid" (line 7 test output: `Error: Kombinasi ruangan tidak valid...`)
- Room fixture: `room` dibuat dengan slug/name random (`${id}:r`), tetapi room combination validation mungkin expect room names/slugs yang specific (GKR, R1, R2, R3)
- **Fixture tidak sesuai production constraint**: room validation logic (validateRoomCombination) tidak menerima room arbitrary

**Konfirmasi**: Room validation seharusnya skip jika test room, atau test perlu gunakan seeded room names yang valid.

---

### Test #7: `voucher-booking-core-simple.test.ts:173` — Parallel Voucher Race

**Error Message:**

```
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:

0 !== 1

    at TestContext.<anonymous> (voucher-booking-core-simple.test.ts:173:10)
```

**Code Context (line 173):**

```typescript
const succ = [a, b].filter((x) => x.success).length;
assert.equal(succ, 1);
```

**Preceding Code (line 141-170):**

```typescript
const [a, b] = await Promise.all([
  createBookingCore({ ..., roomIds: [r1.id], redemptionId: v.id }, user.id, db),
  createBookingCore({ ..., roomIds: [r2.id], redemptionId: v.id }, user.id, db),
]);
```

**Alasan Gagal:**
Kedua booking (`a` dan `b`) gagal (`success = false`), jadi `succ = 0`, tetapi test expect `1`.

**Root Cause (Spekulasi dari Logic):**

- **Voucher race**: voucher `v` digunakan oleh dua booking paralel; seharusnya satu sukses (atomic update), satu ditolak (voucher sudah used)
- **Kemungkinan**: kedua booking ditolak karena:
  1. Room validation error (sama seperti test #6)
  2. Voucher validation error (expiry/status check sebelum atomic update)
  3. DB transaction rollback (kedua gagal karena pre-check validation)

**Konfirmasi**: Race voucher atomic update bekerja jika pre-validation pass. Jika room validation gagal di pre-check, voucher tidak sampai ke atomic update phase, jadi kedua booking gagal.

**Conclusion**: Test #6 dan #7 kemungkinan **sama-sama fixture room validation issue**, bukan voucher race logic issue.

---

## 5. Catatan: 91 Pass dengan Prisma Client Lama

**Status Actual:**

- 91 test pass ✓
- 7 test fail (4 migration issue, 3 fixture issue)
- Prisma client: **lama** (generated sebelum schema update Tahap 2–3)
- Schema: **baru** (LEGACY_CLOSED, MonitoringChainEvent, attemptNumber, dll sudah di schema.prisma)
- Test DB: **lama** (belum migrasi retry-chain dan F&B)

**Implikasi:**

- Test yang pass: **bukan hasil final**, karena:
  1. Prisma types belum regenerate (enum `ChainStatus.LEGACY_CLOSED` belum exposed)
  2. Test DB schema outdated (kolom baru belum ada)
  3. Test yang pakai monitoring chain logic belum jalan (fixture test DB missing columns)

**Verifikasi Final Butuh:**

1. `prisma generate` (regenerate client dengan schema baru)
2. Apply migration retry-chain + F&B ke test DB
3. Re-run test suite → expect pass 98–100 (atau identify fixture fix needed)
4. `npm run typecheck` → verify no type errors
5. `npm run lint` → verify no lint errors

**Jangan sebut "91 pass ✓" sebagai hasil akhir** sampai prisma generate + migration + re-test selesai.

---

## Summary

| Item             | Status                                                            |
| ---------------- | ----------------------------------------------------------------- |
| Test DB          | `kaktus_coffee_db_test` via `DATABASE_URL_TEST` ✓ bukan prod      |
| Migration script | `prisma migrate deploy` dengan env `DATABASE_URL_TEST`            |
| Test #5 fail     | Race overlap validation; fixture state issue                      |
| Test #6 fail     | Room combination validation; fixture room name issue              |
| Test #7 fail     | Parallel voucher race; sama dengan #6 (room validation pre-check) |
| 91 pass caveat   | Prisma client lama + schema baru + DB lama = not final result     |
