# Panduan Alur Kerja Tim (Team Workflow)

Dokumen ini mengatur tata kelola kolaborasi tim Kaktus Coffee (6 anggota) agar pengembangan sistem berjalan tertib, bebas konflik, dan terstandarisasi.

## 1. Pembagian Area Tanggung Jawab

| Divisi                      | Anggota | Direktori Kerja Utama | Tanggung Jawab                                                                                                                                                                             |
| --------------------------- | ------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **AI Full-Stack Developer** | 2 Orang | `apps/web/`           | Antarmuka pelanggan mobile-first (390px), Dashboard admin desktop (1440px), API Server Actions, Integrasi Auth.js, Prisma ORM, dan Invoice PDF.                                            |
| **Data Science Specialist** | 2 Orang | `notebooks/`          | Analisis eksplorasi data (EDA), peramalan tren okupansi ruangan, segmentasi nilai pelanggan (RFM), dan analisis sentimen ulasan. Akses database menggunakan akun baca-saja `analytics_ro`. |
| **Next-Gen AI Engineer**    | 2 Orang | `services/ai/`        | Pengembangan microservice FastAPI, model rekomendasi menu dan ruangan, integrasi vision/multimodal untuk analisis kepatuhan shift worker, serta endpoint inference.                        |

---

## 2. Konvensi Branching Git

Basis branch utama adalah **`main`** (dilindungi, produksi stabil). Semua fitur baru dikembangkan pada branch terpisah dengan format penamaan:

- `feat/<fitur>`: Penambahan fitur baru.
  - Contoh: `feat/booking-step-one`, `feat/room-merging-logic`, `feat/recommendation-engine`
- `fix/<isu>`: Perbaikan bug atau perbaikan logika.
  - Contoh: `fix/hold-expiry-timer`, `fix/exclusion-constraint-active-check`
- `data/<analisis>`: Analisis data atau notebook Data Science.
  - Contoh: `data/occupancy-eda`, `data/rfm-segmentation`
- `docs/<topik>`: Pembaruan dokumentasi teknis.
  - Contoh: `docs/api-specification`, `docs/setup-guide`
- `chore/<tugas>`: Pembaruan dependensi, linter, atau konfigurasi tooling.
  - Contoh: `chore/update-pnpm-dependencies`

---

## 3. Format Commit (Conventional Commits)

Semua pesan commit **wajib** mengikuti standar [Conventional Commits](https://www.conventionalcommits.org/):

```text
<tipe>(<lingkup opsional>): <deskripsi singkat imperative>

[deskripsi detail jika diperlukan]
```

### Tipe yang Diizinkan:

- `feat`: Fitur baru untuk pengguna/aplikasi.
- `fix`: Perbaikan bug.
- `docs`: Perubahan atau penambahan dokumentasi.
- `style`: Format kode, whitespace, semicolon (tanpa mengubah logika).
- `refactor`: Refaktor kode yang tidak menambah fitur atau memperbaiki bug.
- `perf`: Optimasi performa.
- `test`: Penambahan atau perbaikan unit/integration test.
- `chore`: Pemeliharaan build, dependencies, atau konfigurasi CI/CD.

### Contoh Pesan Commit:

- `feat(booking): add 45-minute hold timer utility with WIB timezone`
- `fix(prisma): ensure BookingRoom isActive is false on cancellation`
- `docs(db): document analytics_ro user setup and exclusion rules`

---

## 4. Alur Pull Request (PR) & Code Review

1. **Self-Check Sebelum Push**:
   Jalankan pemeriksaan lokal:
   ```bash
   pnpm lint
   pnpm build
   ```
2. **Buka Pull Request ke branch `main`**:
   - Berikan judul yang jelas sesuai format commit.
   - Cantumkan rangkuman perubahan, tangkapan layar (jika terkait UI/grafik), dan cara menguji perubahannya.
3. **Wajib Review Minimal 1 Orang**:
   - Setiap PR **harus ditinjau dan disetujui (Approved) oleh minimal 1 rekan tim** sebelum di-merge.
   - Reviewer memeriksa: kejelasan kode, type-safety TypeScript (bebas `any`), penanganan timezone UTC/WIB, dan integritas transaksi database.
4. **Merge Strategy**:
   - Gunakan **Squash and Merge** atau **Rebase and Merge** untuk menjaga riwayat git di branch `main` tetap bersih dan linear.
