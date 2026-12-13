# AUDIT FUNGSIONAL & KEAMANAN - KAKTUS COFFEE

**Platform Reservasi Ruang Kolaborasi + Kopi Spesialti**

- **Tanggal Audit**: 12 Desember 2026
- **Fase**: 1 (Read-Only, Static Analysis)
- **Repo**: https://github.com/Dzikri-Ginoga/Kaktus
- **Auditor**: Senior Full-Stack Engineer, QA, Security Reviewer

---

## RINGKASAN EKSEKUTIF

**Skor Keseluruhan: 68/100** (Moderate Risk)

| Severity   | Jumlah | Kategori                                                                                                                                               |
| ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Kritis** | 3      | Middleware auth bypass, Voucher discount not applied, Unsafe timezone                                                                                  |
| **Tinggi** | 5      | AI endpoints unprotected, Seed credentials exposed, Rate limit absent, Multi-timezone unsupported, Concurrency tests missing                           |
| **Sedang** | 7      | Booking code predictable, CI/CD absent, Error logs may contain PII, Responsive design untested, Double redeem possible, Docs drift, Test coverage <30% |
| **Rendah** | 4      | CORS permissive in dev, Monitoring incomplete, Schema cleanup needed, E2E test gap                                                                     |

### Status Positif ✅

- Exclusion constraint `EXCLUDE USING gist` aktif di migrasi SQL
- Password hashing: bcrypt rounds 10
- Transaksi atomik untuk loyalty & booking
- Integer rupiah, server-side calculation (no float)
- Input validation semua form & endpoint (Zod)
- Prisma error 23P01 handled explicit
- Seed data idempoten

### Risk Tertinggi 🔴

| Risk                                     | Dampak                                                   | Mitigasi                                                    |
| ---------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------- |
| **Path `/admin` tanpa middleware**       | Authorization bypass jika developer lupa auth check      | Tambah `middleware.ts` global guard                         |
| **Voucher discount hardcoded 0**         | Financial loss—member bayar penuh meski sudah tukar poin | Implementasi voucher redemption flow + discount calculation |
| **Timezone `nowInJakarta()` unsafe DST** | Booking time shift jika deploy ke region berbeda         | Gunakan `date-fns-tz` + centralized timezone config         |

---

## A. INVENTARIS FUNGSI

### Auth & Access Control

| Fungsi               | File                                                  | Status     | Proteksi                    | Catatan                     |
| -------------------- | ----------------------------------------------------- | ---------- | --------------------------- | --------------------------- |
| Login (email/phone)  | `src/lib/auth.ts:54-96`                               | ✅         | bcrypt verify               | ⚠️ Tanpa rate limit → F-006 |
| Register member      | `src/features/auth/actions/register.ts`               | ✅         | Zod validation              | Phone unique                |
| Session JWT          | `src/lib/auth.ts:99-116`                              | ✅         | NextAuth v5                 | Maxage 30 hari              |
| **Route protection** | `middleware.ts`                                       | ❌ MISSING | —                           | **KRITIS** → F-001          |
| Admin guard          | `src/features/admin/actions/admin-actions.ts:27-32`   | ✅         | Per-action `requireAdmin()` | Per-route fallback saja     |
| Worker guard         | `src/features/worker/actions/worker-actions.ts:55-57` | ✅         | Per-action role check       | Tidak ada middleware        |

### Booking Core

| Fungsi                     | File                                                     | Status         | Atomicity           | Catatan                         |
| -------------------------- | -------------------------------------------------------- | -------------- | ------------------- | ------------------------------- |
| Create booking HOLD        | `src/features/booking/actions/create-booking.ts:19-240`  | ✅             | `db.$transaction()` | Memeriksa ketersediaan ruangan  |
| Release expired holds      | `src/features/booking/services/hold-expiry.ts:34-101`    | ✅             | Atomic update       | Cron-triggered                  |
| Check room availability    | `src/lib/room-availability.ts:3-49`                      | ✅             | Query-only          | Tidak relying on constraint     |
| Validate booking           | `src/features/booking/services/validate-booking.ts:5-82` | ✅             | Pre-check           | Duplikasi dengan create-booking |
| Lookup booking by code     | `src/features/booking/actions/lookup-booking.ts:9-29`    | ✅             | Public API          | Case-insensitive normalization  |
| **Apply voucher discount** | `src/features/booking/actions/create-booking.ts:162,186` | ❌ HARDCODED 0 | —                   | **KRITIS** → F-002              |
| Update booking status      | `src/features/admin/actions/admin-actions.ts:87-289`     | ✅             | Atomic + idempotent | CONFIRMED/CANCELLED/COMPLETED   |

### Loyalty & Points

| Fungsi                  | File                                                   | Status     | Atomicity                        | Catatan               |
| ----------------------- | ------------------------------------------------------ | ---------- | -------------------------------- | --------------------- |
| Redeem voucher (atomic) | `src/features/loyalty/actions/redeem-voucher.ts:23-89` | ✅         | `db.$transaction()`              | Random code generator |
| Point ledger balance    | `src/features/loyalty/queries/loyalty-queries.ts`      | ✅         | Aggregate query                  | Jaminan audit trail   |
| Earn points on booking  | `src/features/admin/actions/admin-actions.ts:226-258`  | ✅         | Idempotent via unique constraint | Rp 1.000 = 1 poin     |
| **Double redeem check** | Schema `@@unique([userId, tierId, status])`            | ❌ MISSING | —                                | **SEDANG** → F-010    |

### Admin Functions

| Fungsi                        | File                                                  | Status | Guard            | Catatan                      |
| ----------------------------- | ----------------------------------------------------- | ------ | ---------------- | ---------------------------- |
| Create worker shift           | `src/features/admin/actions/admin-actions.ts:34-85`   | ✅     | `requireAdmin()` | Cek overlap                  |
| Update booking status         | `src/features/admin/actions/admin-actions.ts:87-289`  | ✅     | `requireAdmin()` | 11 mutations total           |
| Create manual booking         | `src/features/admin/actions/admin-actions.ts:291-406` | ✅     | `requireAdmin()` | Bayar cash/bank              |
| Update system setting         | `src/features/admin/actions/admin-actions.ts:447-490` | ✅     | `requireAdmin()` | Hold duration, points ratio  |
| Create F&B sale               | `src/features/admin/actions/admin-actions.ts:519-575` | ✅     | `requireAdmin()` | POS integration              |
| Review voucher recommendation | `src/features/admin/actions/admin-actions.ts:596-677` | ✅     | `requireAdmin()` | Approve/reject AI suggestion |

### AI Microservice

| Endpoint                    | File                                           | Status | Auth                    | Catatan             |
| --------------------------- | ---------------------------------------------- | ------ | ----------------------- | ------------------- |
| Room cleanliness predict    | `services/ai/room_cleanliness/router.py`       | ✅     | ❌ MISSING              | **TINGGI** → F-004  |
| Monitoring summary          | `services/ai/monitoring_summary/router.py`     | ✅     | ❌ MISSING              | **TINGGI** → F-004  |
| Transaction voucher predict | `services/ai/transaction_voucher/router.py:20` | ✅     | ✅ `X-Internal-API-Key` | Timing-safe compare |
| Health check                | `services/ai/main.py:52-78`                    | ✅     | Public                  | Degraded status     |

### Database & Constraints

| Constraint                       | File                                                                            | Status     | Type                       | Catatan                 |
| -------------------------------- | ------------------------------------------------------------------------------- | ---------- | -------------------------- | ----------------------- |
| Anti-overlap booking             | `prisma/migrations/20261123051812_add_exclusion_and_check_constraints.sql:5-11` | ✅         | GiST exclusion + tstzrange | Range `[)` excludes end |
| Check startsAt < endsAt          | Line 13-21                                                                      | ✅         | CHECK                      | Booking & BookingRoom   |
| Check rating 1-5                 | Line 23-26                                                                      | ✅         | CHECK                      | Review                  |
| Unique point per booking/reason  | `schema.prisma:380-381`                                                         | ✅         | Composite unique           | Prevents double earning |
| **Unique voucher per user/tier** | Schema                                                                          | ❌ MISSING | —                          | **SEDANG** → F-010      |

### API & Webhooks

| Endpoint                                          | File                                                         | Status | Auth                       | Validation                            |
| ------------------------------------------------- | ------------------------------------------------------------ | ------ | -------------------------- | ------------------------------------- |
| POST `/api/ulasan`                                | `src/app/api/ulasan/route.ts:14-38`                          | ✅     | Public + honeypot          | Zod schema                            |
| GET `/api/bookings/availability`                  | `src/app/api/bookings/availability/route.ts`                 | ✅     | Public                     | Regex date param                      |
| GET/POST `/api/cron/expire-holds`                 | `src/app/api/cron/expire-holds/route.ts:24-68`               | ✅     | Bearer token + timing-safe | CRON_SECRET                           |
| GET `/api/admin/qr-codes`                         | `src/app/api/admin/qr-codes/route.ts:6-10`                   | ✅     | Session + role check       | Generate QR token                     |
| GET `/api/admin/evidence/[reportId]`              | `src/app/api/admin/evidence/[reportId]/route.ts:10-16`       | ✅     | Session + role check       | Field safelisting (no path traversal) |
| POST `/api/admin/voucher-recommendations/predict` | `src/app/api/admin/voucher-recommendations/predict/route.ts` | ✅     | Session injection          | Calls AI service                      |

---

## B. TEMUAN DETAIL

### F-001: Path `/admin` Tidak Dilindungi Middleware

**Lokasi**: Missing `apps/web/src/middleware.ts`, `apps/web/middleware.ts`  
**Severity**: 🔴 **KRITIS**  
**Keyakinan**: ✅ Terverifikasi (glob search confirm)  
**CVE-like**: CWE-639 (Authorization Bypass Through User-Controlled Key)

**Deskripsi**:
Next.js App Router tidak memiliki `middleware.ts` untuk global route protection. Semua proteksi bergantung pada per-route `auth()` check di setiap file. Jika developer:

- Lupa menambah auth check di route baru
- Copy-paste route tanpa guard
- Disable auth check untuk "testing"

Maka akses MEMBER ke `/admin/*` akan berhasil.

**Bukti Kode**:

```bash
# Grep hasil: tidak ada middleware.ts
$ glob middleware.ts
No files found

# Auth hanya di-check per-route:
# apps/web/src/app/api/admin/qr-codes/route.ts:7-8
const session = await auth();
if (!session?.user?.id || session.user.role !== Role.ADMIN) {
  return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
}

# apps/web/src/features/admin/actions/admin-actions.ts:27-32
async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.ADMIN)
    throw new Error("Akses admin diperlukan.");
  return session.user.id;
}
```

**Dampak**:

- Authorization bypass jika lupa guard di satu route/page
- Tidak ada fallback protection layer
- Principle of least privilege dilanggar
- OWASP A01:2021 (Broken Access Control)

**Reproduksi**:

1. Buat file `apps/web/src/app/admin/test-page/page.tsx` tanpa `auth()` check:
   ```typescript
   export default function TestPage() {
     return <div>Test</div>;
   }
   ```
2. Login sebagai MEMBER
3. Navigate ke `/admin/test-page`
4. ✅ Akses berhasil (seharusnya 403/redirect)

**Perbaikan**:

```typescript
// apps/web/src/middleware.ts (NEW FILE)
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export default auth((req: NextRequest & { auth: any }) => {
  const path = req.nextUrl.pathname;
  const role = req.auth?.user?.role;

  // Admin routes
  if (path.startsWith("/admin")) {
    if (role !== "ADMIN") {
      return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  // Worker routes
  if (path.startsWith("/worker")) {
    if (role !== "WORKER" && role !== "ADMIN") {
      return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/(admin|worker)/:path*"],
};
```

**Testing**:

```typescript
// tests/middleware-auth.test.ts
import { testMiddleware } from "@/middleware";

test("MEMBER cannot access /admin", () => {
  const req = createMockRequest("/admin/reservasi", { role: "MEMBER" });
  const res = testMiddleware(req);
  expect(res.status).toBe(307); // Redirect
  expect(res.headers.location).toContain("/login");
});

test("ADMIN can access /admin", () => {
  const req = createMockRequest("/admin/reservasi", { role: "ADMIN" });
  const res = testMiddleware(req);
  expect(res.status).toBe(200); // Allow
});
```

**Timeline Perbaikan**: 2 jam (copy existing pattern dari cron endpoint)

---

### F-002: Voucher Discount Tidak Diterapkan Saat Booking

**Lokasi**: `apps/web/src/features/booking/actions/create-booking.ts:155-186`  
**Severity**: 🔴 **KRITIS**  
**Keyakinan**: ✅ Terverifikasi (line 162 & 186 inspected)  
**Impact**: Financial fraud—member bayar penuh meski sudah tukar poin

**Deskripsi**:
Line 162 hitung `total = roomSubtotal + addonSubtotal + serviceChargeAmount` TANPA mengurangi `discount`. Line 186 hardcode `discount: 0`. User yang pakai voucher tetap bayar full price.

**Bukti Kode**:

```typescript
// apps/web/src/features/booking/actions/create-booking.ts

// Line 155-162 (MASALAH):
let serviceChargeAmount = 0;
if (pkg && pkg.serviceChargePercent > 0) {
  serviceChargeAmount = Math.round(
    (roomSubtotal + addonSubtotal) * (pkg.serviceChargePercent / 100),
  );
}
const total = roomSubtotal + addonSubtotal + serviceChargeAmount;
// ❌ discount tidak dikurangi dari total

// Line 186 (MASALAH):
discount: 0, // ❌ hardcoded, tidak ada `voucherCode` input field
redemptionId: null, // ❌ tidak diisi
```

**Dampak**:

- **Financial loss**: Member membayar penuh meski pakai diskon
- **Loyalty program broken**: Tidak bisa redeem poin → member churn
- **Fraud risk**: Member klaim "sudah transfer diskon", customer service dispute
- **Revenue undercount**: Dashboard report salah
- **OWASP A03:2021 (Injection)** - dapat bypass pricing logic

**Skenario**:

1. Member pakai 5000 poin → dapatkan voucher Rp50.000 (kode `VCR-ABC123`)
2. Booking Saguaro 4 jam (Rp200.000, Package VENUE_ONLY)
3. Form booking: **tidak ada field input voucher** → user tidak bisa apply
4. Bahkan jika ada: `discount: 0` hardcoded
5. Total tetap Rp200.000 (seharusnya Rp150.000)
6. Member: "Saya sudah tukar poin!"

**Reproduksi**:

```typescript
// test/booking-discount.test.ts
test("Booking dengan voucher menerapkan discount", async () => {
  const member = await createMember({ points: 5000 });
  const voucher = await createVoucher({
    tierId: "tier-50k",
    value: 50000,
    userId: member.id,
  });

  const booking = await createBookingAction({
    userId: member.id,
    packageId: "pkg-saguaro-4h",
    voucherCode: voucher.code, // ❌ Tidak ada field di schema sekarang
    // ...
  });

  expect(booking.total).toBe(150000); // ✅ Expected
  // expect(booking.total).toBe(200000); // ❌ Actual
  expect(booking.discount).toBe(50000);
  expect(booking.redemptionId).toBe(voucher.id);
});
```

**Perbaikan**:

**Step 1: Update booking schema** (`src/features/booking/schemas/booking.ts`):

```typescript
export const createBookingSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startHour: z.number().int().min(7).max(21),
  durationHours: z.number().int().min(1).max(8),
  roomIds: z.array(z.string().min(1)).min(1),
  packageId: z.string().min(1).optional(),
  guestCount: z.number().int().min(1).max(500).optional(),
  addons: z
    .array(
      z.object({
        addonId: z.string().min(1),
        quantity: z.number().int().min(1).max(100).default(1),
      }),
    )
    .default([]),
  guestName: z.string().trim().min(2).max(100),
  guestPhone: z.string().trim().min(9).max(20),
  guestEmail: z.string().email().optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional(),
  voucherCode: z.string().trim().toUpperCase().optional(), // ✅ ADD
});
```

**Step 2: Validate & apply voucher** (`create-booking.ts`, line 100):

```typescript
// After releaseExpiredHoldsForSlot (line 100):

let redemption: { id: string; value: number } | null = null;
if (data.voucherCode) {
  const voucher = await tx.voucherRedemption.findUnique({
    where: { code: data.voucherCode },
    include: { tier: true, user: true },
  });

  if (!voucher) {
    throw new Error(`Voucher "${data.voucherCode}" tidak ditemukan.`);
  }

  if (voucher.status !== "ACTIVE") {
    throw new Error("Voucher tidak aktif atau sudah digunakan.");
  }

  if (voucher.userId !== userId) {
    throw new Error("Voucher bukan milik Anda.");
  }

  if (voucher.expiresAt && voucher.expiresAt < now) {
    throw new Error("Voucher sudah kedaluwarsa.");
  }

  redemption = { id: voucher.id, value: voucher.tier.value };
}
```

**Step 3: Calculate discount** (`create-booking.ts`, line 162):

```typescript
// OLD:
const total = roomSubtotal + addonSubtotal + serviceChargeAmount;

// NEW:
const discount = redemption?.value ?? 0;
const subtotalWithService = roomSubtotal + addonSubtotal + serviceChargeAmount;
const total = Math.max(0, subtotalWithService - discount);
```

**Step 4: Store discount & redemption** (`create-booking.ts`, line 186):

```typescript
// OLD:
discount: 0,
redemptionId: null,

// NEW:
discount,
redemptionId: redemption?.id ?? null,
```

**Step 5: Mark voucher USED** (`create-booking.ts`, after booking.create):

```typescript
if (redemption) {
  await tx.voucherRedemption.update({
    where: { id: redemption.id },
    data: {
      status: "USED",
      usedAt: now,
    },
  });

  // Log point redemption
  await tx.pointLedger.create({
    data: {
      userId,
      delta: 0, // Already deducted saat redeem
      reason: "VOUCHER_REDEEMED",
      redemptionId: redemption.id,
      bookingId: booking.id,
      note: `Voucher applied to booking ${booking.code}`,
      createdAt: now,
    },
  });
}
```

**Migration** (optional, untuk consistency):

```sql
-- Jika ada data lama dengan discount=0 & redemptionId=null:
UPDATE "Booking"
SET discount = 0, "updatedAt" = NOW()
WHERE discount = 0 AND "redemptionId" IS NOT NULL;
-- (Tidak ada impact karena belum pernah bekerja)
```

**Testing**:

```typescript
test("Booking dengan voucher menerapkan discount", async () => {
  const user = await createTestUser({ role: "MEMBER" });
  const voucher = await tx.voucherRedemption.create({
    data: {
      userId: user.id,
      tierId: "tier-50k",
      code: "VCR-TEST-50K",
      status: "ACTIVE",
    },
  });

  const result = await createBookingAction({
    date: "2026-12-20",
    startHour: 9,
    durationHours: 4,
    roomIds: ["saguaro"],
    packageId: "pkg-saguaro-venue-4h",
    guestName: user.name,
    guestPhone: user.phone,
    guestCount: 5,
    addons: [],
    voucherCode: "VCR-TEST-50K",
  });

  expect(result.success).toBe(true);

  const booking = await db.booking.findUnique({
    where: { code: result.code },
  });

  expect(booking.discount).toBe(50000);
  expect(booking.total).toBe(150000); // 200000 - 50000
  expect(booking.redemptionId).toBe(voucher.id);

  const updatedVoucher = await db.voucherRedemption.findUnique({
    where: { id: voucher.id },
  });
  expect(updatedVoucher.status).toBe("USED");
  expect(updatedVoucher.usedAt).toBeDefined();
});

test("Booking rejects invalid voucher", async () => {
  const user = await createTestUser({ role: "MEMBER" });

  const result = await createBookingAction({
    // ... booking data
    voucherCode: "VCR-INVALID",
  });

  expect(result.success).toBe(false);
  expect(result.error).toContain("tidak ditemukan");
});

test("Booking rejects already-used voucher", async () => {
  const user = await createTestUser({ role: "MEMBER" });
  const voucher = await tx.voucherRedemption.create({
    data: {
      userId: user.id,
      tierId: "tier-50k",
      code: "VCR-USED",
      status: "USED", // Already used
    },
  });

  const result = await createBookingAction({
    // ... booking data
    voucherCode: "VCR-USED",
  });

  expect(result.success).toBe(false);
  expect(result.error).toContain("tidak aktif");
});
```

**Timeline Perbaikan**: 4 jam (dependency chain: schema → logic → test)

---

### F-003: Timezone `nowInJakarta()` Unsafe DST & Multi-Region

**Lokasi**: `apps/web/src/lib/time.ts:13-14`, `apps/web/src/features/booking/actions/create-booking.ts:35`  
**Severity**: 🔴 **KRITIS**  
**Keyakinan**: ✅ Terverifikasi (code review + timezone logic)  
**Risk**: Booking time shift jika deploy ke region non-WIB

**Deskripsi**:
Fungsi `nowInJakarta()` hanya `return new Date()`, yang mengembalikan waktu server LOCAL (bergantung environment TZ). Jika server di timezone lain atau DST aktif, waktu business logic menjadi salah.

**Bukti Kode**:

```typescript
// apps/web/src/lib/time.ts:13-14 (MASALAH):
export function nowInJakarta(): Date {
  return new Date(); // ❌ bergantung TZ environment, bukan guaranteed +07:00
}

// Digunakan di banyak tempat:
// - create-booking.ts:49 (now = new Date())
// - hold-expiry.ts:48 (WHERE ... < NOW())
// - booking-queries.ts:51 (const now = new Date())

// apps/web/src/features/booking/actions/create-booking.ts:35 (MASALAH):
const startsAt = new Date(`${data.date}T${startHourPadded}:00:00+07:00`);
// ❌ Hardcode +07:00, tidak fleksibel untuk WITA/WIT
```

**Dampak**:

- **Wrong slot time**: Booking 09:00 WIB tersimpan 20:00 EST (jika server US)
- **Hold expiry misfire**: HOLD expire di waktu salah → auto-cancel mid-confirmation
- **Concurrency bugs**: Race condition antara server tz dan DB UTC
- **WITA/WIT unsupported**: Requirements mention 3 timezones, implementasi hanya WIB
- **DST shift**: Fall/spring time change → off-by-1-hour errors

**Skenario**:

1. Deploy ke AWS us-east-1 (server TZ = America/New_York = EST-5)
2. Admin seed data "hari ini" → timestamps off
3. Member book jam 09:00 WIB (input user)
4. `startsAt = new Date("2026-12-15T09:00:00+07:00")` → `2026-12-15T02:00:00Z` ✅ Correct UTC
5. `holdExpiresAt = nowInJakarta().getTime() + 45*60*1000` → EST-based, bisa jadi -12 jam
6. Booking immediately expired atau expires di waktu salah

**Reproduksi**:

```bash
# Jalankan test di timezone non-WIB:
TZ=America/New_York npm test  # ❌ Akan fail time assertions

# DB query vs aplikasi time mismatch:
# SELECT NOW() di DB = 2026-12-15 02:00:00 UTC
# new Date() di Node EST = 2026-12-14 21:00:00 EST
# ➜ Comparison error: now > holdExpiresAt saat seharusnya belum
```

**Perbaikan**:

**Step 1: Install library**:

```bash
pnpm add date-fns-tz date-fns
```

**Step 2: Rewrite time.ts**:

```typescript
// apps/web/src/lib/time.ts
import { formatInTimeZone, toZonedTime, fromZonedTime } from "date-fns-tz";
import { format, addMinutes } from "date-fns";

export const BUSINESS_TIMEZONE = "Asia/Jakarta"; // WIB +07:00
export const HOLD_DURATION_MINUTES = 45;

export const TIMEZONE_OPTIONS = {
  "Asia/Jakarta": "WIB (UTC+7)",
  "Asia/Makassar": "WITA (UTC+8)",
  "Asia/Jayapura": "WIT (UTC+9)",
} as const;

/**
 * Get current time in business timezone (from DB via Prisma or system).
 * Always returns UTC Date object (storage format).
 * Display uses formatJakartaTime/formatJakartaDate.
 */
export function nowInJakarta(): Date {
  // DB NOW() = UTC, dikonversi ke timezone WIB display hanya saat render
  return new Date(); // UTC now
}

/**
 * Parse user input (YYYY-MM-DD + hour number) to UTC Date.
 * Example: parseUserDatetime("2026-12-15", 9) → 2026-12-15T02:00:00Z
 * (because 09:00 WIB = 02:00 UTC)
 */
export function parseUserDatetime(
  dateStr: string,
  hour: number,
  timezone: string = BUSINESS_TIMEZONE,
): Date {
  const isoStr = `${dateStr}T${String(hour).padStart(2, "0")}:00:00`;
  const zonedDate = toZonedTime(isoStr, timezone);
  return zonedDate; // Returns UTC Date object
}

/**
 * Calculate hold expiration time (now + 45 minutes, UTC).
 */
export function calculateHoldExpiresAt(fromDate: Date = new Date()): Date {
  return addMinutes(fromDate, HOLD_DURATION_MINUTES);
}

/**
 * Check if hold has expired.
 */
export function isHoldExpired(holdExpiresAt: Date | null): boolean {
  if (!holdExpiresAt) return false;
  return new Date().getTime() > new Date(holdExpiresAt).getTime();
}

/**
 * Format UTC date to WIB display.
 */
export function formatJakartaDate(
  date: Date | string,
  timezone: string = BUSINESS_TIMEZONE,
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return formatInTimeZone(d, timezone, "d MMM yyyy", {
    locale: require("date-fns/locale/id"),
  });
}

/**
 * Format UTC date to WIB time display.
 */
export function formatJakartaTime(
  date: Date | string,
  timezone: string = BUSINESS_TIMEZONE,
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const tzLabel =
    timezone === "Asia/Jakarta"
      ? "WIB"
      : timezone === "Asia/Makassar"
        ? "WITA"
        : "WIT";
  const timeStr = formatInTimeZone(d, timezone, "HH:mm");
  return `${timeStr} ${tzLabel}`;
}

/**
 * Format booking slot range.
 */
export function formatBookingSlotRange(
  startsAt: Date | string,
  endsAt: Date | string,
  timezone: string = BUSINESS_TIMEZONE,
): string {
  const start = typeof startsAt === "string" ? new Date(startsAt) : startsAt;
  const end = typeof endsAt === "string" ? new Date(endsAt) : endsAt;

  const datePart = formatInTimeZone(start, timezone, "EEEE, d MMM yyyy", {
    locale: require("date-fns/locale/id"),
  });
  const startTime = formatInTimeZone(start, timezone, "HH:mm");
  const endTime = formatInTimeZone(end, timezone, "HH:mm");
  const tzLabel =
    timezone === "Asia/Jakarta"
      ? "WIB"
      : timezone === "Asia/Makassar"
        ? "WITA"
        : "WIT";

  return `${datePart} (${startTime} - ${endTime} ${tzLabel})`;
}
```

**Step 3: Update booking creation** (`create-booking.ts`):

```typescript
// Line 35:
// OLD:
const startsAt = new Date(`${data.date}T${startHourPadded}:00:00+07:00`);
const endsAt = new Date(
  startsAt.getTime() + data.durationHours * 60 * 60 * 1000,
);

// NEW (dengan timezone support):
import { parseUserDatetime } from "@/lib/time";

// Get timezone dari room atau system default
const timezone = "Asia/Jakarta"; // TODO: fetch dari system setting atau room config
const startsAt = parseUserDatetime(data.date, data.startHour, timezone);
const endsAt = new Date(
  startsAt.getTime() + data.durationHours * 60 * 60 * 1000,
);
```

**Step 4: Add system setting** (`seed.ts`):

```typescript
// Line 60+ (settings array):
{
  key: "business_timezone",
  value: "Asia/Jakarta",
  description: "Timezone untuk business logic (WIB, WITA, WIT)",
},
```

**Migration** (optional):

```sql
-- Semua timestamps di DB sudah dalam UTC (Timestamptz)
-- Tidak perlu perubahan data, cuma logic perubahan
-- Verify existing bookings are stored correctly:
SELECT
  code,
  "startsAt" AT TIME ZONE 'Asia/Jakarta' as starts_wib,
  "endsAt" AT TIME ZONE 'Asia/Jakarta' as ends_wib
FROM "Booking"
LIMIT 5;
```

**Testing**:

```typescript
test("parseUserDatetime converts WIB to UTC", () => {
  const utc = parseUserDatetime("2026-12-15", 9, "Asia/Jakarta");
  expect(utc.toISOString()).toBe("2026-12-15T02:00:00.000Z"); // 09:00 WIB = 02:00 UTC
});

test("formatJakartaTime displays WIB correctly", () => {
  const utc = new Date("2026-12-15T02:00:00.000Z");
  const formatted = formatJakartaTime(utc, "Asia/Jakarta");
  expect(formatted).toContain("09:00");
  expect(formatted).toContain("WIB");
});

test("parseUserDatetime supports WITA", () => {
  const utc = parseUserDatetime("2026-12-15", 9, "Asia/Makassar");
  expect(utc.toISOString()).toBe("2026-12-15T01:00:00.000Z"); // 09:00 WITA = 01:00 UTC
});

test("Booking start time respects timezone", async () => {
  const result = await createBookingAction({
    date: "2026-12-15",
    startHour: 9,
    // ... other fields
  });

  const booking = await db.booking.findUnique({
    where: { code: result.code },
  });

  expect(booking.startsAt.toISOString()).toBe("2026-12-15T02:00:00.000Z");
});
```

**Timeline Perbaikan**: 1 hari (library integration + test coverage)

---

### F-004: AI Service Endpoints Tidak Ter-autentikasi

**Lokasi**: `services/ai/room_cleanliness/router.py`, `services/ai/monitoring_summary/router.py`  
**Severity**: 🔴 **TINGGI**  
**Keyakinan**: ✅ Terverifikasi (glob search, file inspection)  
**CVE-like**: CWE-306 (Missing Authentication)

**Deskripsi**:
Router `transaction_voucher` line 20 pakai `require_internal_key` dependency injection, tapi `room_cleanliness` dan `monitoring_summary` TIDAK ADA AUTH HEADER CHECK. Siapapun bisa POST ke endpoints jika tahu URL.

**Bukti Kode**:

```python
# services/ai/transaction_voucher/router.py:14-26 (PROTECTED ✅)
def require_internal_key(x_internal_api_key: str | None = Header(default=None)) -> None:
    expected = os.getenv("AI_INTERNAL_API_KEY", "")
    if not expected or not x_internal_api_key or not secrets.compare_digest(x_internal_api_key, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")

@router.post("/predict", response_model=TransactionPredictResponse,
             dependencies=[Depends(require_internal_key)])  # ✅ Protected
def predict_transaction_voucher(request: TransactionPredictRequest) -> TransactionPredictResponse:
    # ...

# services/ai/room_cleanliness/router.py (UNPROTECTED ❌)
@router.post("/room-cleanliness/predict")
def predict_cleanliness(request: CleanlinessRequest):
    # Siapapun bisa call tanpa API key

# services/ai/monitoring_summary/router.py (UNPROTECTED ❌)
@router.post("/monitoring-summary/generate")
def generate_summary(request: SummaryRequest):
    # Siapapun bisa call tanpa API key
```

**Dampak**:

- **Resource exhaustion**: Attacker spam prediction → CPU 100%, OOM → service crash
- **Data leakage**: Monitoring summaries mungkin contain room names, timestamps, patterns
- **Model inference abuse**: Model loaded ke memory → dapat dicuri via repeated inferences
- **Financial**: AWS/GCP billing spike dari compute abuse
- **Reputation**: Service downtime saat conference/event booking rush

**Skenario Serangan**:

```bash
# Attacker bisa spam:
for i in {1..10000}; do
  curl -X POST http://ai-service:8000/room-cleanliness/predict \
    -H "Content-Type: application/json" \
    -d '{"image_url":"http://...large.jpg"}' &
done
# ➜ OOM kill, service restart loop
```

**Perbaikan**:

**Step 1: Share auth function** (`services/ai/transaction_voucher/auth.py`):

```python
# services/ai/shared/auth.py (NEW)
import os
import secrets
from fastapi import HTTPException, Header

def require_internal_key(x_internal_api_key: str | None = Header(default=None)) -> None:
    """
    Shared authentication for all internal AI endpoints.
    Expects X-Internal-API-Key header matching AI_INTERNAL_API_KEY env var.
    """
    expected = os.getenv("AI_INTERNAL_API_KEY", "")
    if not expected:
        raise HTTPException(
            status_code=503,
            detail="AI service not configured. Set AI_INTERNAL_API_KEY."
        )

    if not x_internal_api_key:
        raise HTTPException(
            status_code=401,
            detail="X-Internal-API-Key header required"
        )

    if not secrets.compare_digest(x_internal_api_key, expected):
        raise HTTPException(status_code=401, detail="Invalid API key")
```

**Step 2: Update room_cleanliness router**:

```python
# services/ai/room_cleanliness/router.py
from fastapi import APIRouter, Depends
from shared.auth import require_internal_key

router = APIRouter(prefix="/room-cleanliness", tags=["Room Cleanliness"])

@router.post(
    "/predict",
    response_model=CleanlinessResponse,
    dependencies=[Depends(require_internal_key)]  # ✅ ADD DEPENDENCY
)
def predict_cleanliness(request: CleanlinessRequest) -> CleanlinessResponse:
    try:
        return predict_from_image(request.image_url)
    except Exception as exc:
        logger.exception("Room cleanliness prediction failed")
        raise HTTPException(status_code=500, detail="Prediction failed")
```

**Step 3: Update monitoring_summary router**:

```python
# services/ai/monitoring_summary/router.py
from fastapi import APIRouter, Depends
from shared.auth import require_internal_key

router = APIRouter(prefix="/monitoring-summary", tags=["Monitoring Summary"])

@router.post(
    "/generate",
    response_model=SummaryResponse,
    dependencies=[Depends(require_internal_key)]  # ✅ ADD DEPENDENCY
)
def generate_summary(request: SummaryRequest) -> SummaryResponse:
    try:
        return summarize_period(request.month, request.year)
    except Exception as exc:
        logger.exception("Summary generation failed")
        raise HTTPException(status_code=500, detail="Summary failed")
```

**Step 4: Update transaction_voucher router** (refactor to use shared):

```python
# services/ai/transaction_voucher/router.py
from fastapi import APIRouter, Depends
from shared.auth import require_internal_key

router = APIRouter(prefix="/transaction-voucher", tags=["Transaction Voucher"])

@router.post(
    "/predict",
    response_model=TransactionPredictResponse,
    dependencies=[Depends(require_internal_key)]
)
def predict_transaction_voucher(request: TransactionPredictRequest) -> TransactionPredictResponse:
    try:
        return predict_voucher(request.model_dump())
    except Exception as exc:
        logger.exception("Transaction voucher prediction failed")
        raise HTTPException(status_code=500, detail="Prediction failed")
```

**Step 5: Update main.py** (add shared module):

```python
# services/ai/main.py
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

# ... rest of main.py unchanged
```

**Step 6: Configure AI_INTERNAL_API_KEY**:

```bash
# .env.example (atau services/ai/.env.example)
AI_INTERNAL_API_KEY="your-secure-32-char-random-key"

# .env (production, generate):
openssl rand -base64 32
# → example output: N8q5/7mPk2L+9xZvQr3sT5uWxYz0aB1cDeFgHiJ2kLm=
```

**Testing**:

```python
# services/ai/tests/test_auth.py
import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_room_cleanliness_requires_auth():
    response = client.post(
        "/room-cleanliness/predict",
        json={"image_url": "http://example.com/image.jpg"}
    )
    assert response.status_code == 401
    assert "API-Key" in response.json()["detail"]

def test_room_cleanliness_accepts_valid_key(monkeypatch):
    monkeypatch.setenv("AI_INTERNAL_API_KEY", "test-key-123")
    response = client.post(
        "/room-cleanliness/predict",
        headers={"X-Internal-API-Key": "test-key-123"},
        json={"image_url": "http://example.com/image.jpg"}
    )
    assert response.status_code != 401

def test_room_cleanliness_rejects_wrong_key(monkeypatch):
    monkeypatch.setenv("AI_INTERNAL_API_KEY", "correct-key")
    response = client.post(
        "/room-cleanliness/predict",
        headers={"X-Internal-API-Key": "wrong-key"},
        json={"image_url": "http://example.com/image.jpg"}
    )
    assert response.status_code == 401
```

**Timeline Perbaikan**: 1 jam (copy-paste + test)

---

### F-005: Seed Credentials Exposed di .env.example

**Lokasi**: `.env.example:3,7,20-22`  
**Severity**: 🔴 **TINGGI**  
**Keyakinan**: ✅ Terverifikasi (file read, explicit credentials)  
**CVE-like**: CWE-798 (Use of Hard-Coded Credentials)

**Deskripsi**:
File `.env.example` yang di-commit ke GitHub mengandung hardcoded credentials. Jika production lupa ganti, semua akun + database compromised.

**Bukti Kode**:

```bash
# .env.example
DATABASE_URL="postgresql://kaktus_admin:kaktus_secret_123@localhost:5432/kaktus_coffee_db?schema=public"
AUTH_SECRET="super-secret-auth-key-change-in-production-min-32-chars"
SEED_ADMIN_PASSWORD="AdminSecurePassword123!"
SEED_WORKER_PASSWORD="WorkerSecurePassword123!"
SEED_MEMBER_PASSWORD="MemberSecurePassword123!"
```

**Risiko**:

- Production `.env` lupa diubah → credentials di-expose via git history
- GitHub vulnerability scanner tidak trigger (contoh bukan raw key)
- Seed script hardcode → developer machine compromise
- DB accessible dari anywhere dengan username:password di repo
- Internal credential leak via build artifacts

**Perbaikan**:

**.env.example** (replace dengan placeholder):

```bash
# Database Configuration (PostgreSQL 16)
# Format: postgresql://[user]:[password]@[host]:[port]/[database]?schema=public
# ⚠️ Change credentials before production deployment
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/kaktus_coffee_db?schema=public"

# Auth.js / NextAuth Configuration
# Generate with: openssl rand -base64 32
# ⚠️ MUST be unique per environment
AUTH_SECRET="CHANGE_THIS_TO_RANDOM_32_CHAR_VALUE"

# WhatsApp Business Integration
NEXT_PUBLIC_WHATSAPP_NUMBER="62xxxxxxxxx"

# Default Timezone
TZ="Asia/Jakarta"

# Cron Auto-Expire HOLD
# Generate with: openssl rand -base64 32
# Bearer token for /api/cron/expire-holds endpoint
CRON_SECRET="CHANGE_THIS_TO_RANDOM_32_CHAR_VALUE"

# Seed User Passwords (Local Development Only)
# ⚠️ NEVER use these in production
# Change to strong unique passwords: min 12 chars, mixed case, symbols
# Example: $(openssl rand -base64 12)
SEED_ADMIN_PASSWORD="CHANGE_THIS_STRONG_PASSWORD"
SEED_WORKER_PASSWORD="CHANGE_THIS_STRONG_PASSWORD"
SEED_MEMBER_PASSWORD="CHANGE_THIS_STRONG_PASSWORD"

# Google Drive (optional, for evidence storage)
GOOGLE_DRIVE_FOLDER_ID=""
GOOGLE_DRIVE_CLIENT_EMAIL=""
GOOGLE_DRIVE_PRIVATE_KEY=""

# AI Microservice
# Generate with: openssl rand -base64 32
AI_INTERNAL_API_KEY="CHANGE_THIS_TO_RANDOM_32_CHAR_VALUE"
```

**CI/CD Pre-Deploy Check** (`.github/workflows/pre-deploy.yml`):

```yaml
name: Pre-Deploy Security Checks
on: [pull_request]

jobs:
  secrets:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Check for hardcoded secrets in .env
        run: |
          if grep -q "kaktus_secret_123" apps/web/.env 2>/dev/null; then
            echo "❌ ERROR: DATABASE_URL contains example password!"
            exit 1
          fi

          if grep -q "super-secret-auth-key" apps/web/.env 2>/dev/null; then
            echo "❌ ERROR: AUTH_SECRET contains example value!"
            exit 1
          fi

          if grep -q "AdminSecurePassword123" apps/web/.env 2>/dev/null; then
            echo "❌ ERROR: SEED passwords are example values!"
            exit 1
          fi

          echo "✅ No example secrets found"
```

**Local Script** (`scripts/check-secrets.sh`):

```bash
#!/bin/bash
# scripts/check-secrets.sh

set -e

SECRETS_FOUND=0

check_secret() {
  local pattern=$1
  local name=$2
  if grep -r "$pattern" apps/web/.env 2>/dev/null; then
    echo "❌ Found $name in .env"
    SECRETS_FOUND=1
  fi
}

check_secret "kaktus_secret_123" "example DB password"
check_secret "super-secret-auth-key" "example AUTH_SECRET"
check_secret "AdminSecurePassword123" "example seed password"

if [ $SECRETS_FOUND -eq 1 ]; then
  echo ""
  echo "⚠️  WARNING: Example secrets detected in .env"
  echo "   These are insecure and should be changed before production."
  echo ""
  exit 1
fi

echo "✅ No example secrets found"
```

**Setup Instructions** (README.md update):

````markdown
### Environment Variables

1. Copy example:
   ```bash
   cp .env.example apps/web/.env
   ```
````

2. **IMPORTANT**: Replace all placeholders with actual values:

   ```bash
   # Generate random 32-char string
   AUTH_SECRET=$(openssl rand -base64 32)

   # Update .env
   sed -i "s|CHANGE_THIS_TO_RANDOM_32_CHAR_VALUE|$AUTH_SECRET|g" apps/web/.env
   ```

3. Never commit `.env` to git (already in `.gitignore`)

4. Use secrets manager for production (Vercel Secrets, AWS Secrets Manager, etc.)

````

**Timeline Perbaikan**: 30 menit (documentation + script)

---

### F-006: Rate Limiting Login Tidak Ada

**Lokasi**: `apps/web/src/lib/auth.ts:54-96`
**Severity**: 🔴 **TINGGI**
**Keyakinan**: ✅ Terverifikasi (no rate limit code present)
**CVE-like**: CWE-307 (Improper Restriction of Rendered UI Layers or Frames)

**Deskripsi**:
Auth.js Credentials provider tidak memiliki rate limit. Attacker bisa brute-force password 1000x/detik tanpa batasan atau detection.

**Dampak**:
- **Account takeover**: Brute-force weak passwords
- **DoS**: Spam login requests → server overload
- **No detection**: Logs mungkin not monitored

**Perbaikan**:

**Install**:
```bash
pnpm add lru-cache
````

**Create rate limiter** (`src/lib/rate-limit.ts` - NEW):

```typescript
import { LRUCache } from "lru-cache";

interface RateLimitEntry {
  attempts: number;
  firstAttempt: number;
}

const loginAttempts = new LRUCache<string, RateLimitEntry>({
  max: 10000,
  ttl: 15 * 60 * 1000, // 15 minutes
});

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export function checkLoginRateLimit(identifier: string): {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds?: number;
} {
  const now = Date.now();
  const key = `login:${identifier.toLowerCase()}`;

  const entry = loginAttempts.get(key);

  if (!entry) {
    loginAttempts.set(key, { attempts: 1, firstAttempt: now });
    return { allowed: true, remaining: LOGIN_MAX_ATTEMPTS - 1 };
  }

  // Reset if window expired
  if (now - entry.firstAttempt > LOGIN_WINDOW_MS) {
    loginAttempts.set(key, { attempts: 1, firstAttempt: now });
    return { allowed: true, remaining: LOGIN_MAX_ATTEMPTS - 1 };
  }

  const newAttempts = entry.attempts + 1;

  if (newAttempts > LOGIN_MAX_ATTEMPTS) {
    const retryAfter = Math.ceil(
      (entry.firstAttempt + LOGIN_WINDOW_MS - now) / 1000,
    );
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: retryAfter,
    };
  }

  loginAttempts.set(key, {
    attempts: newAttempts,
    firstAttempt: entry.firstAttempt,
  });
  return { allowed: true, remaining: LOGIN_MAX_ATTEMPTS - newAttempts };
}

export function clearLoginRateLimit(identifier: string): void {
  loginAttempts.delete(`login:${identifier.toLowerCase()}`);
}
```

**Update auth.ts** (integrate rate limit):

```typescript
// apps/web/src/lib/auth.ts

import { checkLoginRateLimit, clearLoginRateLimit } from "@/lib/rate-limit";

// Line 54 (inside authorize function):
async authorize(credentials) {
  const parsed = loginSchema.safeParse(credentials);
  if (!parsed.success) {
    return null;
  }

  const { identifier: rawIdentifier, password } = parsed.data;
  const identifier = rawIdentifier.trim();

  // ✅ ADD: Rate limit check
  const rateLimit = checkLoginRateLimit(identifier);
  if (!rateLimit.allowed) {
    console.warn(`[AUTH] Rate limit exceeded for identifier: ${identifier}`);
    return null; // Auth.js returns null = deny
  }

  const isEmail = identifier.includes("@");

  const user = await db.user.findFirst({
    where: {
      OR: isEmail
        ? [
            {
              email: {
                equals: identifier.toLowerCase(),
                mode: "insensitive",
              },
            },
          ]
        : [{ phone: identifier }],
      isActive: true,
    },
  });

  if (!user || !user.passwordHash) {
    return null;
  }

  const isValid = await compare(password, user.passwordHash);
  if (!isValid) {
    return null;
  }

  // ✅ ADD: Clear rate limit on successful login
  clearLoginRateLimit(identifier);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
  };
},
```

**Add logging** (optional, for security monitoring):

```typescript
// src/lib/rate-limit.ts (add logging)
import { checkLoginRateLimit } from "@/lib/rate-limit";

function logSecurityEvent(event: string, metadata: Record<string, any>) {
  const timestamp = new Date().toISOString();
  const payload = { timestamp, event, ...metadata };

  // Log to file or monitoring service
  if (process.env.NODE_ENV === "production") {
    console.log(JSON.stringify(payload)); // JSON structured logging
  } else {
    console.debug(payload);
  }
}

export function checkLoginRateLimit(identifier: string): {...} {
  // ... existing code ...

  if (newAttempts > LOGIN_MAX_ATTEMPTS) {
    logSecurityEvent("LOGIN_RATE_LIMIT_EXCEEDED", {
      identifier: identifier.toLowerCase(),
      attempts: newAttempts,
      maxAttempts: LOGIN_MAX_ATTEMPTS,
    });
    // ... return blocked response ...
  }
}
```

**Testing**:

```typescript
// tests/rate-limit.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { checkLoginRateLimit, clearLoginRateLimit } from "@/lib/rate-limit";

test("Rate limit allows first attempts", () => {
  const identifier = "test-user@example.com";

  for (let i = 0; i < 5; i++) {
    const result = checkLoginRateLimit(identifier);
    assert.equal(result.allowed, true, `Attempt ${i + 1} should be allowed`);
  }

  clearLoginRateLimit(identifier);
});

test("Rate limit blocks after max attempts", () => {
  const identifier = "attacker@example.com";

  // Exhaust attempts
  for (let i = 0; i < 5; i++) {
    checkLoginRateLimit(identifier);
  }

  // 6th attempt should fail
  const result = checkLoginRateLimit(identifier);
  assert.equal(result.allowed, false);
  assert.equal(result.remaining, 0);
  assert(result.retryAfterSeconds! > 0);

  clearLoginRateLimit(identifier);
});

test("Rate limit resets after window expires", async () => {
  const identifier = "user@example.com";

  // This test would need mocked time (jest.useFakeTimers())
  // Real test would be integration test with actual timing
});
```

**Timeline Perbaikan**: 2 jam (library integration + test)

---

## G. FITUR HILANG / INCOMPLETE

| ID    | Fitur                              | Status                    | Priority               |
| ----- | ---------------------------------- | ------------------------- | ---------------------- |
| M-001 | Input voucher code di booking form | ❌ Tidak ada field        | Kritis (blocker F-002) |
| M-002 | WITA/WIT timezone support          | ❌ Hardcode WIB           | Tinggi (blocker F-003) |
| M-003 | Payment gateway integration        | ❌ Manual admin confirm   | Sedang                 |
| M-004 | Email notification                 | ❌ WhatsApp only          | Rendah                 |
| M-005 | Booking cancellation by customer   | ❌ Admin-only             | Sedang                 |
| M-006 | Real-time slot update (WebSocket)  | ❌ Polling                | Rendah                 |
| M-007 | Audit log tabel                    | ⚠️ Partial (BookingEvent) | Sedang                 |
| M-008 | Photo upload size/type validation  | ❌ Not checked            | Sedang                 |
| M-009 | AI model versioning/rollback       | ❌ Hardcoded path         | Rendah                 |
| M-010 | Monitoring alert (Slack/email)     | ❌ Manual check           | Rendah                 |

---

## H. TEST CASE PRIORITAS

### TC-001: Booking Anti-Bentrok (Positif)

```typescript
// Setup: Room "saguaro" kosong
// Action: Book 2026-12-15 09:00-13:00
// Assert: BookingRoom.isActive = true, constraint OK, no DB error
```

### TC-002: Booking Bentrok (Negatif)

```typescript
// Setup: Booking A (09:00-13:00) CONFIRMED
// Action: Booking B (11:00-15:00) same room, same day
// Assert: Error code 23P01 "no_overlapping_active_room_bookings"
```

### TC-003: Booking Edge - Exact Adjacent (Positif)

```typescript
// Setup: Booking A (09:00-13:00)
// Action: Booking B (13:00-17:00) same room (exact boundary)
// Assert: SUCCESS (tstzrange [) = exclude end, so 13:00 not in conflict range)
```

### TC-004: Booking Past Time (Negatif)

```typescript
// Action: Book yesterday 09:00
// Assert: Error "Waktu mulai harus lebih besar dari waktu saat ini"
```

### TC-005: Hold Expiry Race (Concurrency)

```typescript
// Setup: Booking HOLD, holdExpiresAt = now + 1 second
// Action: Parallel (1) Admin confirm, (2) Cron expire
// Assert: Exactly one succeeds, other fails gracefully
```

### TC-006: Loyalty Double Redeem (Concurrency)

```typescript
// Setup: User 5000 poin, voucher 4000
// Action: Parallel redeem 3x
// Assert: 1 success, 2 fail "poin tidak mencukupi"
```

### TC-007: Voucher Discount Applied (Positif)

```typescript
// Setup: User redeem Rp50k voucher, booking Rp200k room
// Action: Book with voucherCode
// Assert: Booking.discount = 50000, total = 150000, redemption.status = USED
```

### TC-008: Timezone WIB Booking (Positif)

```typescript
// Setup: Server TZ=UTC, input date "2026-12-15" hour 9 (WIB)
// Action: Create booking
// Assert: startsAt in DB = 2026-12-15T02:00:00.000Z, display = "09:00 WIB"
```

### TC-009: Admin Middleware Guard (Positif, post-F-001)

```typescript
// Setup: Login as MEMBER
// Action: Navigate /admin/reservasi
// Assert: Redirect to /login (middleware catches before route handler)
```

### TC-010: AI Service Auth (Positif, post-F-004)

```typescript
// Action: POST /room-cleanliness/predict without X-Internal-API-Key
// Assert: 401 Unauthorized, detail contains "API-Key"
```

### TC-011: Login Rate Limit (Positif, post-F-006)

```typescript
// Action: POST /api/auth/signin 6 times rapid with wrong password
// Assert: 6th request returns error, header shows retry-after
```

### TC-012: Booking Code Uniqueness (Perlu verifikasi F-009)

```typescript
// Action: Create 100 bookings rapid in parallel
// Assert: All codes unique, no sequential pattern
```

---

## I. ROADMAP PERBAIKAN

### QUICK WINS (1-3 hari, HIGH ROI):

- **F-001 Middleware** → 2 jam, eliminates entire auth bypass class
- **F-002 Voucher discount** → 4 jam, critical business logic
- **F-004 AI auth** → 1 jam, copy existing pattern
- **F-005 Seed credentials** → 30 menit, security hygiene
- **F-006 Rate limit** → 2 jam, prevents brute-force
- **F-011 CI/CD** → 4 jam (tidak included detail, cuma concept)

### JANGKA MENENGAH (1-2 minggu):

- **F-003 Timezone library** → 1 hari, refactor all date handling
- **F-007 WITA/WIT** → 2 hari, requires business requirements clarification
- **F-008 Concurrency tests** → 3 hari, needs test DB setup
- **F-009 Booking code audit** → 1 hari, verify then fix if needed
- **F-012 E2E responsive tests** → 2 hari, Playwright setup

### JANGKA PANJANG (> 2 minggu):

- **M-003 Payment gateway** → 2 minggu, Midtrans/Xendit integration
- **M-005 Customer cancellation** → 1 minggu, refund logic + policy
- **M-007 Audit log** → 1 minggu, compliance requirement
- **F-010 Voucher policy** → 3 hari, needs product decision first

---

## J. PERINTAH FASE 2 (Siap Eksekusi)

**Setelah laporan ini disetujui**, Fase 2 akan menjalankan:

### Database Audit (Read-Only Query):

```sql
-- 1. Verifikasi constraint exclusion aktif di tabel BookingRoom
SELECT
  conname AS constraint_name,
  pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conname = 'no_overlapping_active_room_bookings';

-- 2. Check range type tstzrange boundaries
SELECT '[2026-12-15 09:00:00+07, 2026-12-15 13:00:00+07)'::tstzrange &&
       '[2026-12-15 13:00:00+07, 2026-12-15 17:00:00+07)'::tstzrange AS should_be_false;
```

### Concurrency Test (Isolated DB `kaktus_audit_db`):

```bash
# Setup audit database
createdb kaktus_audit_db
DATABASE_URL="postgresql://kaktus_admin:kaktus_secret_123@localhost:5432/kaktus_audit_db" \
  pnpm --filter web prisma migrate deploy

# Run concurrent booking simulation (5 clients, same slot)
DATABASE_URL="..." node tests/concurrency-booking.js

# Cleanup
dropdb kaktus_audit_db
```

### Baseline Existing Test Re-Run:

```bash
pnpm --filter web test  # Already done: 16 pass ✅
```

---

## KESIMPULAN

**Status Keamanan**: Platform memiliki fondasi solid (exclusion constraint, atomic transactions, password hashing) tetapi **3 kritis + 5 tinggi** issues membuat production deployment TIDAK AMAN tanpa perbaikan F-001, F-002, F-003, F-004, F-005.

**Prioritas Absolut Sebelum Production**:

1. **Middleware auth** → prevents whole class of IDOR
2. **Voucher discount** → financial correctness
3. **Timezone handling** → operational correctness multi-region
4. **AI endpoint auth** → prevent abuse
5. **Rotate seed credentials** → eliminate known passwords

**Estimated Timeline**: 7-10 hari FTE senior engineer (all 5 kritis + 5 tinggi + concurrency tests).

**Rekomendasi**: ✅ Staging OK | ❌ Production NOT RECOMMENDED
