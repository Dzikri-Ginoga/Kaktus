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

Seed idempoten akan menginisialisasi:

- Akun contoh: **ADMIN**, **WORKER**, dan **MEMBER**.
- Ruangan awal: Monstera A, Cactus B, dan Loft C.
- Fasilitas Add-on: Proyektor & layar, Layar 4K & HDMI, Mikrofon nirkabel.
- Tingkatan voucher loyalty poin (Rp 50.000 & Rp 150.000).
- Menu kopi spesialti (Espresso, Signature Latte, V60, Cold Brew).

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

## Dokumentasi Terkait

- [Arsitektur Sistem](docs/architecture.md)
- [Dokumentasi Basis Data & Rule Transaksi](docs/database.md)
- [Workflow Tim & Pembagian Tugas](docs/team-workflow.md)
