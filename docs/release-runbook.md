# Kaktus Coffee Release Runbook

**Versi:** 1.0  
**Tanggal:** 2026-12-13  
**Tim:** Release Engineering + QA

## Prasyarat

- [ ] Backup database production selesai dan terverifikasi
- [ ] Backup file storage (Supabase/Google Drive) selesai
- [ ] Akses SSH/console ke server staging dan production
- [ ] Variabel environment production sudah disiapkan dan divalidasi (lihat checklist env di bawah)
- [ ] CI/CD pipeline hijau (lint, typecheck, test lulus)
- [ ] Approval dari stakeholder

## Environment Variables Checklist

### Web App (`apps/web`)

- [ ] `DATABASE_URL` (PostgreSQL connection string dengan schema=public)
- [ ] `DIRECT_URL` (untuk migrasi Prisma, tanpa connection pooling)
- [ ] `AUTH_SECRET` (minimal 32 karakter, cryptographically random)
- [ ] `NEXTAUTH_URL` (URL publik aplikasi, misal https://kaktuscoffee.com)
- [ ] `AI_SERVICE_URL` (URL layanan AI internal)
- [ ] `AI_INTERNAL_API_KEY` (shared secret untuk autentikasi AI)
- [ ] `CRON_SECRET` (untuk `/api/cron/expire-holds`, wajib di production)
- [ ] `TRUST_PROXY_HEADERS="true"` (penting: rate limit per-IP hanya efektif bila diset)
- [ ] `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_BUCKET` (storage foto)
- [ ] `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_DRIVE_CLIENT_EMAIL`, `GOOGLE_DRIVE_PRIVATE_KEY` (optional backup storage)
- [ ] `NEXT_PUBLIC_WHATSAPP_NUMBER` (nomor WA publik untuk kontak)
- [ ] `TZ=Asia/Jakarta`

### AI Service (`services/ai`)

- [ ] `ANALYTICS_DATABASE_URL` (PostgreSQL read-only untuk agregasi)
- [ ] `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`
- [ ] `GEMINI_TIMEOUT_SECONDS` (default 30)
- [ ] `AI_INTERNAL_API_KEY` (sama dengan web app)
- [ ] `APP_TIMEZONE=Asia/Jakarta`
- [ ] `CORS_ALLOW_ORIGINS` (pisahkan dengan koma bila multiple)
- [ ] `ORT_THREADS` (optional, default 2)

**PENTING:** Jangan pernah set `FORCE_SEED_PRODUCTION=true` di production. Variabel ini hanya untuk override guard di development/staging.

## Tahap 1: Staging Deployment

### 1.1 Pre-deployment Check

```bash
# Verifikasi database staging connectivity
psql "$DATABASE_URL" -c "SELECT current_database(), version();"

# Verifikasi migrasi status
cd apps/web
pnpm exec prisma migrate status
```

### 1.2 Deploy Migrasi Database

```bash
# Pastikan DIRECT_URL tersedia (non-pooled connection)
pnpm exec prisma migrate deploy

# Waktu estimasi: ~3 detik untuk 19 migrasi (diukur pada DB lokal kosong)
# Konfirmasi: 19/19 migrasi selesai tanpa error
```

### 1.3 Deploy Aplikasi

```bash
# Build aplikasi web
cd apps/web
pnpm build

# Start aplikasi (sesuaikan dengan deployment platform: PM2, Docker, Vercel, dll)
pnpm start
```

### 1.4 Smoke Test Staging

```bash
# Jalankan smoke test otomatis
export BASE_URL=https://staging.kaktuscoffee.com
export CRON_SECRET=<staging_cron_secret>
cd apps/web
pnpm exec tsx scripts/smoke/run-smoke.ts

# Manual checks:
# - Navigasi ke halaman publik (/, /menu, /ulasan, /reservasi/cek)
# - Login sebagai admin, worker, member
# - Buat booking test, cek WhatsApp template generation
# - Verifikasi monitoring report upload foto
# - Cek admin dashboard analytics summary
```

### 1.5 Rollback Plan (Staging)

Jika deployment gagal:

```bash
# Rollback aplikasi ke versi sebelumnya (via deployment platform)
# Contoh PM2:
pm2 reload ecosystem.config.js --update-env

# Rollback migrasi database (HANYA jika migrasi gagal di tengah jalan)
# Prisma tidak mendukung auto-rollback; gunakan backup restore:
pg_restore -d kaktus_staging_db < backup-staging-YYYYMMDD-HHMMSS.dump
```

## Tahap 2: Production Deployment

### 2.1 Pre-deployment Check

```bash
# Verifikasi backup production terbaru
# Konfirmasi backup file: D:\backups\kaktus-coffee-YYYYMMDD-HHMMSS\
ls -lh /path/to/backups/

# Verifikasi database connection
psql "$DATABASE_URL" -c "SELECT current_database(), count(*) FROM \"Booking\";"

# Cek migrasi status
cd apps/web
pnpm exec prisma migrate status
```

### 2.2 Maintenance Mode (Optional)

```bash
# Jika deployment memerlukan downtime, aktifkan maintenance page
# (implementasi tergantung infrastruktur: Nginx, Cloudflare, dll)
```

### 2.3 Deploy Migrasi Database

```bash
# CONCURRENTLY index creation tidak memblokir reads/writes
pnpm exec prisma migrate deploy

# Monitor: lihat output "All migrations have been successfully applied"
```

### 2.4 Deploy Aplikasi

```bash
# Build production
cd apps/web
NODE_ENV=production pnpm build

# Restart aplikasi (zero-downtime jika menggunakan load balancer)
# Contoh PM2:
pm2 reload kaktus-web --update-env
```

### 2.5 Post-deployment Verification

```bash
# Smoke test production
export BASE_URL=https://kaktuscoffee.com
export CRON_SECRET=<production_cron_secret>
cd apps/web
pnpm exec tsx scripts/smoke/run-smoke.ts

# Manual checks (5-10 menit):
# - Login admin: verifikasi dashboard, buat booking manual
# - Login member: buat booking, cek flow pembayaran
# - Worker: upload monitoring report dengan foto
# - Cek cron job: curl -H "Authorization: Bearer $CRON_SECRET" https://kaktuscoffee.com/api/cron/expire-holds
# - Monitoring: cek error logs, database connection pool, response time
```

### 2.6 Rollback Plan (Production)

#### Rollback Aplikasi (prioritas tinggi)

```bash
# Rollback ke versi commit sebelumnya
pm2 reload kaktus-web --update-env

# Atau via Git revert + redeploy
git revert <commit_hash>
git push origin main
# Trigger CI/CD redeploy
```

#### Rollback Index Migrasi `20261212220000_add_performance_indexes`

**PENTING:** `prisma migrate resolve --rolled-back` TIDAK BEKERJA untuk migrasi yang sudah sukses (error P3012). Gunakan SQL manual.

```bash
# 1. Drop 9 index secara CONCURRENTLY (tidak memblokir traffic)
# Simpan ke file: rollback-indexes.sql
psql "$DIRECT_URL" -f rollback-indexes.sql
```

**File `rollback-indexes.sql`:**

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

**Verifikasi:**

```bash
psql "$DATABASE_URL" -c "SELECT indexname FROM pg_indexes WHERE schemaname='public' AND indexname IN ('User_role_isActive_idx','Booking_startsAt_idx','VoucherRedemption_userId_status_idx','Review_isPublished_createdAt_idx','Review_isPublished_category_createdAt_idx','Review_menuName_isPublished_idx','Review_userId_idx','MonitoringReport_createdAt_idx','MonitoringReport_verifiedAt_idx');"
# Expected: 0 rows
```

#### Reapply Index (jika rollback terbukti tidak perlu)

```bash
# Simpan ke file: reapply-indexes.sql
psql "$DIRECT_URL" -f reapply-indexes.sql
```

**File `reapply-indexes.sql`:**

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS "User_role_isActive_idx" ON "User"("role", "isActive");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Booking_startsAt_idx" ON "Booking"("startsAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "VoucherRedemption_userId_status_idx" ON "VoucherRedemption"("userId", "status");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Review_isPublished_createdAt_idx" ON "Review"("isPublished", "createdAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Review_isPublished_category_createdAt_idx" ON "Review"("isPublished", "category", "createdAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Review_menuName_isPublished_idx" ON "Review"("menuName", "isPublished");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Review_userId_idx" ON "Review"("userId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "MonitoringReport_createdAt_idx" ON "MonitoringReport"("createdAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "MonitoringReport_verifiedAt_idx" ON "MonitoringReport"("verifiedAt");
```

**Waktu estimasi reapply:** <1 detik pada DB kecil; proporsional dengan ukuran tabel pada production.

#### Rollback Database Penuh (last resort)

```bash
# HANYA jika data corruption atau migrasi gagal tidak dapat diperbaiki
# Downtime: ~5-30 menit tergantung ukuran DB

# Stop aplikasi
pm2 stop kaktus-web

# Restore dari backup
pg_restore -d kaktus_production_db --clean --if-exists < backup-production-YYYYMMDD-HHMMSS.dump

# Restart aplikasi
pm2 start kaktus-web
```

## Tahap 3: Post-Release Monitoring

### 3.1 Metrics to Watch (First 24 hours)

- Error rate di logs aplikasi (target: <0.1%)
- Database query latency (target: p95 <100ms untuk CRUD, p95 <500ms untuk analytics)
- API response time `/api/*` (target: p95 <1s)
- Rate limit hits di `RateLimit` table (cek IP "unknown" untuk deteksi misconfigured proxy headers)
- Cron job `/api/cron/expire-holds` success rate (target: 100%)
- AI service `/health` uptime (target: 99.9%)

### 3.2 Manual Spot Checks

- [ ] Booking flow end-to-end (create → payment → confirmation → WhatsApp template)
- [ ] Worker monitoring report submission dengan foto upload
- [ ] Admin dashboard analytics summary generation (manual trigger + cron)
- [ ] Member point accumulation dan voucher redemption
- [ ] Rate limiting berfungsi per-IP (bukan "unknown" shared bucket)

### 3.3 Rollback Decision Criteria

Lakukan rollback jika:

- Error rate >1% dalam 1 jam pertama
- Database query timeout >10% untuk query umum
- Booking creation gagal >5% dari total attempts
- Security header tidak muncul di production (cek dengan `curl -I`)
- Cron job expire-holds gagal 2x berturut-turut

## Checklist Sign-off

### Staging Deployment

- [ ] Migrasi database lulus tanpa error
- [ ] Smoke test otomatis lulus
- [ ] Manual testing selesai (admin, worker, member flow)
- [ ] Performance baseline dicatat (response time, query latency)
- [ ] Approval dari Product Owner/Tech Lead

### Production Deployment

- [ ] Backup production terverifikasi
- [ ] Migrasi database lulus tanpa error
- [ ] Smoke test production lulus
- [ ] Post-deployment manual checks selesai
- [ ] Monitoring dashboard menunjukkan metrik normal
- [ ] No critical errors dalam 2 jam pertama
- [ ] Approval dari Product Owner

---

**Kontak Darurat:**

- Release Engineer: [nama/kontak]
- Database Admin: [nama/kontak]
- Product Owner: [nama/kontak]

**Referensi:**

- Audit Security Report: `docs/audit-verification-report.md`
- Environment Variables Detail: `apps/web/.env.example`, `services/ai/.env.example`
- Smoke Test Script: `apps/web/scripts/smoke/run-smoke.ts`
