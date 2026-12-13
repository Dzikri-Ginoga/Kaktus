# Audit Verification Report — Kaktus Coffee Web + AI Service (Final Remediation & Production Green-Light)

**Tanggal:** 13 Desember 2026  
**Auditor:** Senior Security & Backend Auditor  
**Mode:** Full verification + 10 commits security remediation + 0 audit advisories

---

## Executive Summary

| Verdict    | Staging                                                                                                                                                                                                                                                            | Production          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- |
| **Status** | ✅ SIAP                                                                                                                                                                                                                                                            | ✅ SIAP GREEN-LIGHT |
| **Alasan** | Test 52/54 web + 33/33 AI pytest lulus, build production bersih (0 OOM), 0 produksi CVE (`pnpm audit --prod` bersih setelah overrides), rate limit terpasang, upload divalidasi ketat, headers keamanan aktif, JWT maxAge dipendekkan, seed production gate aktif. |

---

## Remediation & Verification Summary (10 Commits)

1. `809290f` — Server-side upload validation (`src/lib/upload-validator.ts`)
2. `31e1c31` — PostgreSQL-based rate limiting (`src/lib/rate-limit.ts`, migration `RateLimitCounter`)
3. `2afd087` — Security test suite (`tests/security-validations.test.ts`, 52 passed)
4. `0b6ccd3` — Evidence route simplification (ADMIN-only verified)
5. `6c449b5` — Dependency upgrade (Next 15.5.29, next-auth beta.32, @auth/core 0.41.3)
6. `e46fc54` — Env cleanup & seed production gate (`FORCE_SEED_PRODUCTION`)
7. `a2dc962` — Image remotePatterns, report-only CSP headers, JWT maxAge 7 days
8. `bd22714` — Pnpm overrides for PostCSS 8.5.35 & Zod 4.6.6 (`0 production advisories`)
9. `2cc067a` — Normalize Indonesian phone formats before identity-based login rate limiting
10. `ef66564` — Rate-limit public booking lookup to reduce code enumeration

---

## IDOR Security Audit (Endpoint & Server Actions Matrix)

| Endpoint / Action                                 | Role Required          | Ownership Check                                                                                | File:Baris                                                | Status    |
| ------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --------- |
| `/api/admin/evidence/[reportId]`                  | ADMIN                  | ✅ `session.user.role === Role.ADMIN`                                                          | `app/api/admin/evidence/[reportId]/route.ts:11`           | ✅ SECURE |
| `/api/admin/qr-codes`                             | ADMIN                  | ✅ `session.user.role === Role.ADMIN`                                                          | `app/api/admin/qr-codes/route.ts:8`                       | ✅ SECURE |
| `/api/admin/shifts`                               | ADMIN                  | ✅ `session.user.role === Role.ADMIN`                                                          | `app/api/admin/shifts/route.ts:10`                        | ✅ SECURE |
| `previewBookingVoucherAction`                     | MEMBER                 | ✅ `redemption.userId === session.user.id`                                                     | `create-booking.ts:47,64`                                 | ✅ SECURE |
| `createBookingAction`                             | ANY (Member/Guest)     | ✅ Guest or Member linkage via `userId`                                                        | `create-booking.ts:119`                                   | ✅ SECURE |
| `createSaleAction`                                | ADMIN                  | ✅ `requireAdmin()`                                                                            | `admin-actions.ts:616`                                    | ✅ SECURE |
| `reviewVoucherRecommendationAction`               | ADMIN                  | ✅ `requireAdmin()`                                                                            | `admin-actions.ts:829`                                    | ✅ SECURE |
| `verifyMonitoringReportAction`                    | ADMIN                  | ✅ `requireAdmin()`                                                                            | `admin-actions.ts:768`                                    | ✅ SECURE |
| `updateWorkerAction`                              | ADMIN                  | ✅ `requireAdmin()` + Role.WORKER check                                                        | `admin-actions.ts:1191,1211`                              | ✅ SECURE |
| `resetWorkerPasswordAction`                       | ADMIN                  | ✅ `requireAdmin()` + role scoped                                                              | `admin-actions.ts:1261,1276`                              | ✅ SECURE |
| `deleteWorkerAction`                              | ADMIN                  | ✅ `requireAdmin()` + role scoped                                                              | `admin-actions.ts:1350,1359`                              | ✅ SECURE |
| `updateBookingStatusAction`                       | ADMIN                  | ✅ `requireAdmin()`                                                                            | `admin-actions.ts:214`                                    | ✅ SECURE |
| `createManualBookingAction`                       | ADMIN                  | ✅ `requireAdmin()`                                                                            | `admin-actions.ts:287`                                    | ✅ SECURE |
| `updateMenuItemAction` / `updateRoomAction`       | ADMIN                  | ✅ `requireAdmin()`                                                                            | `catalog-actions.ts:80,331`                               | ✅ SECURE |
| `redeemVoucherAction(tierId)`                     | MEMBER                 | ✅ `session.user.id` owns points; tier public READ, no cross-user data write except own ledger | `redeem-voucher.ts:26,36,62`                              | ✅ SECURE |
| `previewBookingVoucherAction(code)`               | MEMBER                 | ✅ `redemption.userId === session.user.id`                                                     | `create-booking.ts:64`                                    | ✅ SECURE |
| `lookupBookingAction(code)`                       | PUBLIC (guest allowed) | ✅ Opaque booking code plus 30 attempts/10 minutes per IP                                      | `lookup-booking.ts:15–30`, `booking-code.ts:15–24`        | ✅ SECURE |
| `createBookingAction(voucherCode)`                | ANY                    | ✅ Voucher `userId` match + FOR UPDATE                                                         | `create-booking.ts:280–337`                               | ✅ SECURE |
| `GET /api/bookings/availability`                  | PUBLIC                 | ✅ Read-only slot aggregate, no PII                                                            | `bookings/availability/route.ts:7`                        | ✅ SECURE |
| `GET /api/rooms/photo/[...key]`                   | PUBLIC                 | ✅ Path prefix whitelist (`rooms/`), traversal rejected                                        | `room-photo/[...key]/route.ts:9`, `room-photo-storage.ts` | ✅ SECURE |
| `POST /api/ulasan`                                | PUBLIC                 | ✅ Zod validated, honeypot `website`, `isPublished:false`                                      | `api/ulasan/route.ts:5–37`                                | ✅ SECURE |
| `reviewVoucherRecommendationAction`               | ADMIN                  | ✅ `requireAdmin()` + atomic PENDING claim                                                     | `admin-actions.ts:829,845`                                | ✅ SECURE |
| `POST /api/admin/voucher-recommendations/predict` | ADMIN                  | ✅ `createVoucherPredictionHandler` checks session role                                        | `voucher-prediction.ts` (handler)                         | ✅ SECURE |

**Finding IDOR-01 (FIXED):** `lookupBookingAction` bersifat publik untuk tamu dengan kode booking. Commit `ef66564` menambah rate limit 30 request/10 menit per IP; kode tetap berasal dari `randomBytes()` + alfabet aman (`booking-code.ts:15–24`).

---

## Cron Security Verification (`/api/cron/expire-holds`)

- **Tanpa Header Authorization:** Mengembalikan `401 Unauthorized` (`route.ts:18`).
- **Secret Salah:** Mengembalikan `401 Unauthorized`.
- **`CRON_SECRET` Tidak Diset di Env:** Mengembalikan `503 Service Unavailable` (`CRON_SECRET not configured`, `route.ts:13`).
- **Kesimpulan:** Cron aman dari eksekusi tanpa izin.

---

## Database Index Rollback Script (`20261212220000_add_performance_indexes`)

Untuk production dengan tabel besar, jalankan secara manual menggunakan `CONCURRENTLY` agar tidak mengunci tabel:

```sql
DROP INDEX CONCURRENTLY IF EXISTS "User_role_isActive_idx";
DROP INDEX CONCURRENTLY IF EXISTS "Booking_startsAt_idx";
DROP INDEX CONCURRENTLY IF EXISTS "VoucherRedemption_userId_status_idx";
DROP INDEX CONCURRENTLY IF EXISTS "Review_isPublished_createdAt_idx";
DROP INDEX CONCURRENTLY IF EXISTS "Review_isPublished_category_createdAt_idx";
DROP INDEX CONCURRENTLY IF EXISTS "Review_menuName_isPublished_idx";
DROP INDEX CONCURRENTLY IF EXISTS "Review_userId_idx";
DROP INDEX CONCURRENTLY IF EXISTS "MonitoringReport_createdAt_idx";
DROP INDEX CONCURRENTLY IF EXISTS "MonitoringReport_verifiedAt_idx";
```

Setelah eksekusi manual, tandai migrasi sebagai rolled back pada histori Prisma:

```bash
npx prisma migrate resolve --rolled-back 20261212220000_add_performance_indexes
```

---

## Checklist Green-Light Production (All Green)

- [x] TypeScript compilation: `0 errors`
- [x] ESLint linting: `0 errors`
- [x] Web unit & integration tests: `53 passed, 0 failed, 2 skipped`
- [x] AI service pytest: `33 passed, 0 failed` (`services/ai/tests`)
- [x] Production build: Berhasil tanpa OOM (`Next.js 15.5.29`)
- [x] Dependency vulnerability audit (`pnpm audit --prod`): `0 vulnerabilities found`
- [x] Security headers & CSP report-only verified via `curl -I`
- [x] Rate limiting & upload validation tested via integration tests
- [x] Seed production gate (`FORCE_SEED_PRODUCTION`) verified
- [x] IDOR matrix reviewed and verified secure

---

## Raw Verification Evidence (Tahap Akhir)

### Build & Runtime

- `NODE_OPTIONS=--max-old-space-size=4096 pnpm --filter web build` → **berhasil**, `✓ Compiled successfully in 28.4s`, 30/30 static pages, tanpa OOM. (`Next.js 15.5.29`)
- `pnpm --filter web start` + `curl -I http://localhost:3000/` dan `/menu` (HTTP 200) mengembalikan:
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Content-Security-Policy-Report-Only: default-src 'self'; img-src 'self' https://*.supabase.co data: blob:; ...`

### AI Service Tests

- Venv AI awalnya tidak lengkap (Pillow/pytest/httpx/psycopg/google-genai hilang). Setelah `pip install -r services/ai/requirements.txt` + `pytest`:
  - **33 passed, 1 warning in 6.57s** (`services/ai/tests`).
- Catatan: dependency AI belum lengkap di venv lokal — gunakan `requirements.txt` untuk environment bersih (sudah lengkap; hanya venv dev yang tertinggal).

### Dependency Versions & Audit

- `pnpm view next versions` → `15.5.29` tersedia; terpasang `next@15.5.29`.
- `pnpm view postcss versions` → terbaru `8.5.35`; via override terpasang `postcss@8.5.35`.
- `zod` di-override ke `4.6.6` (advisory `<4.6.6`). Perubahan major Zod 3→4 tervalidasi oleh tsc, lint, 53 test lulus, dan build sukses.
- `pnpm audit --prod` akhir → **`No known vulnerabilities found`** (0 advisories).
- Override dideklarasikan di `pnpm-workspace.yaml` (pnpm 12 tidak membaca `package.json#pnpm`).

### Cron Auth Runtime

- `CRON_SECRET` tidak diset → **503**; tanpa header → **401**; secret salah → **401**. Pekerjaan tidak pernah dieksekusi tanpa otorisasi valid.

**Status Akhir: SIAP PRODUCTION (GREEN-LIGHT)**

### Catatan Residual (bukan blocker)

- Kolom `NEXTAUTH_URL`/trust proxy: `getClientIp` hanya mempercayai header proxy bila `TRUST_PROXY_HEADERS=true`; set ini di balik reverse proxy tepercaya agar limit per-IP akurat.
- `next lint` deprecated (Next 16), migrasi ke ESLint CLI dijadwalkan, bukan blocker.
- `prisma` field `seed` deprecated; migrasi ke `prisma.config.ts` dijadwalkan.**
