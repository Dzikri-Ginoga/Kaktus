# Arsitektur Sistem Kaktus Coffee

Dokumen ini menjelaskan rancangan arsitektur tingkat tinggi platform Kaktus Coffee yang mendukung alur kerja 6 anggota tim lintas disiplin: Full-Stack Web Development, Data Science, dan AI Engineering.

## Diagram Arsitektur

```mermaid
flowchart TD
    subgraph ClientLayer["Client Layer"]
        CustomerClient["Customer App (Mobile-first 390px)\n- Booking 3 Langkah\n- HOLD 45 Menit\n- Invoice PDF & WhatsApp"]
        AdminClient["Admin Dashboard (Desktop 1440px)\n- Denah Ruangan & Jadwal\n- Manajemen Reservasi\n- Monitoring Worker & Shift"]
    end

    subgraph AppLayer["Application Layer (Next.js 15 App Router)"]
        WebRoutes["App Router (RSC & Server Actions)\napps/web/src/app"]
        AuthModule["Auth.js v5 (JWT & Credentials)\napps/web/src/lib/auth.ts"]
        FeaturesModule["Feature Modules\n(booking, loyalty, invoice, admin)"]
        PrismaClient["Prisma ORM Client\napps/web/src/lib/db.ts"]
    end

    subgraph DataLayer["Data & Persistence Layer"]
        PostgreSQL["PostgreSQL 16 Database\n- btree_gist Extension\n- GiST Exclusion Constraint\n- Read-Write (kaktus_admin)\n- Read-Only (analytics_ro)"]
    end

    subgraph AIServiceLayer["AI & Analytics Services"]
        FastAPIApp["FastAPI Microservice (services/ai)\n- Rekomendasi Menu & Ruangan\n- Prediksi Okupansi & Load\n- Analisis Kepatuhan Shift"]
        DSNotebooks["Data Science Exploration (notebooks/)\n- EDA & Pola Booking\n- Segmentasi RFM Member"]
    end

    subgraph ExternalServices["External Integration"]
        WhatsAppAPI["WhatsApp Click-to-Chat\n(wa.me manual transfer verification)"]
    end

    CustomerClient -->|HTTPS / UI| WebRoutes
    AdminClient -->|HTTPS / UI| WebRoutes
    WebRoutes --> AuthModule
    WebRoutes --> FeaturesModule
    FeaturesModule --> PrismaClient
    PrismaClient -->|Connection Pool (Port 5432/5433)| PostgreSQL

    CustomerClient -.->|Redirect Manual Payment| WhatsAppAPI

    FastAPIApp -->|REST API / Async Task| WebRoutes
    FastAPIApp -->|Read-Only Queries| PostgreSQL
    DSNotebooks -->|analytics_ro (Port 5432/5433)| PostgreSQL
```

---

## Komponen Sistem

### 1. Web Application (`apps/web`)

- **Framework**: Next.js 15 (App Router) dengan TypeScript strict.
- **Styling**: Tailwind CSS dan shadcn/ui.
- **Autentikasi**: Auth.js (v5) berbasis JWT token, mendukung kredensial (Email/No. HP + Password).
- **Payment Processing**: Menggunakan alur WhatsApp Click-to-Chat manual tanpa payment gateway eksternal, memudahkan konfirmasi transfer langsung ke kasir/admin.

### 2. Database Engine (PostgreSQL)

- **Penyimpanan Nilai Uang**: Integer Rupiah (IDR) tanpa koma desimal untuk menghindari floating-point rounding error.
- **Penyimpanan Waktu**: Timestamp with Time Zone (`timestamptz`), dikonversi ke `Asia/Jakarta` (WIB) pada layer aplikasi.
- **Proteksi Double Booking**: Ditegakkan pada tingkat mesin database menggunakan indeks GiST dan ekstensi `btree_gist`.

### 3. Microservice AI (`services/ai`)

- Dibangun dengan Python (FastAPI).
- Menangani inferensi machine learning, rekomendasi personalisasi menu kopi berdasarkan preferensi ruangan atau histori booking, serta analisis citra kepatuhan monitoring ruangan.

### 4. Lingkungan Analisis Data (`notebooks/`)

- Akses baca-saja khusus untuk tim Data Science ke database operasional melalui user `analytics_ro`, menjaga isolasi transaksi produksi.
