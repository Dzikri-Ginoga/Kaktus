# Kaktus Coffee ☕🌿

> Platform Reservasi Ruang Kolaborasi & Kopi Spesialti

Fondasi monorepo untuk proyek capstone tim Kaktus Coffee yang terdiri dari 6 anggota:

- 2 AI Full-Stack Developer (`apps/web`)
- 2 Data Science Specialist (`notebooks/`)
- 2 Next-Gen AI Engineer (`services/ai/`)

---

## Arsitektur & Teknologi Utama

- **Web App (`apps/web`)**: Next.js (App Router), TypeScript (strict mode), Tailwind CSS, shadcn/ui, Auth.js (v5, JWT Credentials), Prisma ORM.
- **AI Microservice (`services/ai`)**: Python, FastAPI, Uvicorn, Scikit-Learn.
- **Database**: PostgreSQL 16 dengan ekstensi `btree_gist` untuk pencegahan slot bentrok pada level database engine.
- **Package Manager**: `pnpm` monorepo workspace.

---

## Prasyarat Lingkungan

- **Node.js**: v20+ atau v24+
- **pnpm**: v9+ atau v12+
- **Docker & Docker Compose** (atau PostgreSQL lokal)
- **Python**: 3.10+ (untuk AI & Data Science)

---

## Panduan Menjalankan Proyek (Quickstart)

### 1. Salin Environment Variables

```bash
cp .env.example apps/web/.env
```

Sesuaikan nilai `DATABASE_URL`, `AUTH_SECRET`, dan `NEXT_PUBLIC_WHATSAPP_NUMBER` jika diperlukan.

### 2. Jalankan Database (Docker Compose)

Pastikan Docker daemon aktif, lalu jalankan:

```bash
docker compose up -d
```

Container PostgreSQL akan aktif di port `5432` dengan database `kaktus_coffee_db`.

> **Port 5432 sudah dipakai PostgreSQL lain di laptopmu?** Gejalanya Prisma menampilkan error `P1000: Authentication failed` padahal password sudah benar. Jalankan container di port lain, misalnya `5433`:
>
> ```bash
> echo "POSTGRES_PORT=5433" > .env                # file .env di root repo (jangan di-commit)
> docker compose up -d
> ```
>
> Lalu ubah `DATABASE_URL` di `apps/web/.env` menjadi `postgresql://kaktus_admin:kaktus_secret_123@127.0.0.1:5433/kaktus_coffee_db?schema=public`.

### 3. Pasang Dependensi Workspace

```bash
pnpm install
```

### 4. Eksekusi Migrasi Database & Constraint

```bash
pnpm prisma:migrate
```

Perintah ini akan menjalankan migrasi schema dan menerapkan constraint exclusion (`btree_gist`) untuk mencegah overlap ruangan.

### 5. Jalankan Database Seed

```bash
pnpm prisma:seed
```

Seed bersifat idempoten (aman dijalankan berulang) dan mengisi:

**Data master (mengacu pada data operasional Kaktus Coffee Place)**

- **Ruangan**: Saguaro Room (R1 L2), Parodia Room (R2 L2), Opuntia Room (R3 L2), dan Grand Kaktus Room (GKR), plus 4 area patroli non-booking (Main Building, Semi Indoor, Smoking Room, Outdoor Belakang).
- **Paket meeting (36 paket)**: tiap ruangan atau gabungan ruangan (Medium Meeting Room = Saguaro + Parodia, Large Meeting Room = Saguaro + Parodia + Opuntia) memiliki paket 4 jam dan 8 jam untuk jenis **Venue Only**, **F&B Inclusive**, dan **Meeting+** (service 10%).
- **Menu (87 item)**: Starter, Appetizer, Main Course, Ramen, Rice Bowl, Extras, Classic, Signature, Flavoured Latte, Non Coffee, Refresher, dan Tea Based.
- **Tingkatan voucher loyalty poin** dan pengaturan sistem.

**Data dummy (bukan data asli, aman untuk demo)**

- Akun contoh: 1 **ADMIN**, 4 **WORKER**, dan 12 **MEMBER** dengan nomor HP/email fiktif.
- **Add-on** (Proyektor + Screen fullset, TV LED 65", Sound System, Whiteboard): jenisnya sesuai fasilitas Kaktus, **harganya dummy** sampai tarif resmi tersedia.
- Booking, pembayaran, poin, voucher, review, shift worker, dan laporan patroli (kode berawalan `KKT-DEMO-` / `VCR-DEMO-`). Tanggalnya relatif terhadap hari ini dan dibuat ulang setiap seed dijalankan.

Password akun contoh dibaca dari `.env` (`SEED_ADMIN_PASSWORD`, `SEED_WORKER_PASSWORD`, `SEED_MEMBER_PASSWORD`). Daftar email dan nomor HP akun ada di `apps/web/prisma/seed.ts`.

> **Jangan pernah meng-commit data pelanggan asli** (nomor HP, email, alamat) ke repositori ini. Gunakan data dummy untuk seed.

Untuk mengosongkan database lokal lalu mengisi ulang dari awal (semua data lokal terhapus):

```bash
pnpm --filter web prisma migrate reset
```

Untuk melihat isi database secara visual: `cd apps/web && pnpm prisma studio` (http://localhost:5555).

### Catatan Skema Database: Paket & Ruangan Gabungan

Beberapa ruangan Kaktus bisa digabung menjadi ruangan yang lebih besar, sehingga tarif dimodelkan lewat tabel `Package`:

- **Medium Meeting Room** = Saguaro + Parodia. **Large Meeting Room** = Saguaro + Parodia + Opuntia.
- Satu `Package` bisa terhubung ke beberapa `Room`. Saat booking dibuat, sistem membuat satu `BookingRoom` untuk **tiap ruangan fisik**, sehingga exclusion constraint tetap mencegah bentrok (misalnya Large tidak bisa dipesan jika Saguaro sedang terisi).
- `Package.type` (`PackageType`):
  - `VENUE_ONLY`: sewa ruangan saja, `price` = biaya sewa.
  - `FNB_INCLUSIVE`: tanpa biaya sewa, `price` = minimal belanja F&B.
  - `MEETING_PLUS`: layanan full service, `price` = minimal belanja F&B, ditambah `serviceChargePercent` (10%).
- `Room.hourlyRate` hanya tarif acuan (tarif Venue Only 4 jam dibagi 4). Tarif resminya ada di `Package`.
- `Room.qrToken` dipakai worker untuk memindai QR saat patroli, dan `Room.isBookable = false` menandai area patroli yang tidak bisa dipesan.

Setiap perubahan `schema.prisma` harus disertai folder migrasi baru di `apps/web/prisma/migrations/` yang ikut di-commit.

### 6. Jalankan Server Pengembangan Web

```bash
pnpm dev
```

Aplikasi web Next.js dapat diakses di:

- **Pelanggan (Mobile Viewport 390px)**: [http://localhost:3000](http://localhost:3000)
- **Admin Dashboard (Desktop Viewport 1440px)**: [http://localhost:3000/admin](http://localhost:3000/admin)

### 7. Jalankan Service AI (Opsional)

```bash
cd services/ai
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

API docs FastAPI tersedia di: [http://localhost:8000/docs](http://localhost:8000/docs)

---

## Struktur Folder Monorepo

```text
kaktus-coffee/
├─ apps/
│  └─ web/
│     ├─ prisma/ (schema.prisma, seed.ts, migrations/)
│     └─ src/
│        ├─ app/
│        │  ├─ (customer)/        # Halaman pelanggan (mobile-first 390px)
│        │  ├─ (auth)/            # Login & Register
│        │  ├─ admin/             # Panel admin (desktop 1440px)
│        │  └─ api/               # Next.js Route handlers (Auth.js, Webhooks)
│        ├─ features/             # Feature-driven modules (booking, auth, loyalty, dll)
│        ├─ components/ui/        # Komponen shadcn/ui
│        ├─ components/shared/    # BottomNav, AppHeader, BackButton, StatusBadge, dll
│        ├─ lib/                  # db.ts, auth.ts, money.ts, time.ts, whatsapp.ts, dll
│        └─ types/                # Global TypeScript definitions
├─ services/
│  └─ ai/                         # Python FastAPI untuk AI & Data Science tim
├─ notebooks/                     # Analisis data & eksperimen tim Data Science
├─ docs/
│  ├─ architecture.md            # Diagram arsitektur sistem
│  ├─ database.md                # Dokumentasi relasi & exclusion constraint
│  └─ team-workflow.md           # Panduan kolaborasi, branching & review tim
├─ docker-compose.yml
└─ README.md
```

---

## Cron Auto-Expire HOLD

Endpoint portabel:

```text
GET|POST /api/cron/expire-holds
Authorization: Bearer <CRON_SECRET>
```

Isi `CRON_SECRET` di `apps/web/.env`, lalu panggil dari scheduler eksternal setiap 1–5 menit.

VPS (crontab):

```bash
*/5 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://domain-anda/api/cron/expire-holds
```

Vercel Pro: gunakan Cron Jobs dengan jadwal `*/5 * * * *`. Vercel Hobby hanya mendukung cron harian, jadi gunakan cron-job.org atau scheduler eksternal. Di cron-job.org, set method GET dan header `Authorization: Bearer <CRON_SECRET>`.

Endpoint mengembalikan `401` jika secret salah, `503` jika `CRON_SECRET` belum diatur, dan `{ "ok": true, "expired": n }` saat berhasil. HOLD kedaluwarsa tetap tampil `EXPIRED` saat dibaca walau cron terlambat.

---

## Dokumentasi Terkait

- [Arsitektur Sistem](docs/architecture.md)
- [Dokumentasi Basis Data & Rule Transaksi](docs/database.md)
- [Workflow Tim & Pembagian Tugas](docs/team-workflow.md)
- [Laporan Audit Menyeluruh & Perbaikan Web](docs/audit-and-remediation.md)
- [Layanan AI, Evaluasi & Perbandingan Model](services/ai/README.md)
- [Analisis Data Science (Notebook EDA 1-4)](notebooks/README.md)
- [Integrasi EDA di Dashboard Web](docs/eda-di-web.md)
