# Dokumentasi EDA di Web Kaktus Coffee Place

Dokumen ini menjelaskan bagaimana 4 analisis data (EDA 1–4) ditampilkan di web admin Kaktus Coffee Place, baik untuk pemilik/pengelola kafe (bahasa awam) maupun untuk tim pengembang (lampiran teknis).

---

## Ringkasan untuk Pemilik Kafe

| Analisis                                         | Halaman di Web                   | Apa yang Ditampilkan?                                                                                                                                                                              | Seberapa Sering Diperbarui?                                                                                                    |
| :----------------------------------------------- | :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| **EDA 1: Pola Reservasi**                        | `/admin/analytics?tab=booking`   | Status reservasi (lunas, selesai, batal, kedaluwarsa), jam dan hari paling ramai, rata-rata durasi, serta ruangan paling sering dipesan.                                                           | Langsung setiap kali halaman dibuka.                                                                                           |
| **EDA 2: Pola Transaksi F&B**                    | `/admin/analytics?tab=fnb`       | Total transaksi bersih (tidak termasuk yang dibatalkan/void), omzet, rata-rata dan nilai tengah belanja, metode bayar favorit, kelompok menu terlaris, dan jam ramai kasir.                        | Otomatis disimpan sementara selama **1 jam** agar halaman cepat dibuka.                                                        |
| **EDA 3: Performa Pekerja & Pengecekan Ruangan** | `/admin/analytics?tab=worker`    | Kedisiplinan pengecekan ruangan 30 hari terakhir: berapa jadwal yang dicek, tepat waktu, terlalu cepat, terlambat, terlewat, jam rawan terlewat, dan ringkasan hadir/izin/tidak hadir per pekerja. | Otomatis dihitung di latar belakang **setiap 1 jam** (menit ke-17). Halaman hanya membaca hasil terakhir sehingga tetap cepat. |
| **EDA 4: Rekomendasi Voucher Pelanggan**         | `/admin/voucher-recommendations` | Pengelompokan pelanggan (jarang, baru, loyal) dan usulan voucher diskon untuk disetujui atau ditolak admin.                                                                                        | Dijalankan saat admin menekan tombol proses rekomendasi (batch).                                                               |

### Aturan Khusus EDA 3 (Performa Pekerja) yang Perlu Diketahui

1. **Satu jadwal hanya dihitung satu kali dari laporan pertama**: Jika pekerja mengirim lebih dari satu laporan pada jadwal pengecekan yang sama (misalnya pada jam yang sama), sistem hanya mengambil **laporan pertama yang masuk** sebagai wakil jadwal tersebut.
2. **Angka di kartu, grafik, dan tabel dihitung per jadwal (slot), bukan per laporan seperti di notebook**:
   - Karena itu, `Tepat waktu + Terlalu cepat + Terlambat = Pengecekan dilakukan`, dan `Pengecekan dilakukan + Terlewat = Total jadwal`.
   - Di notebook analisis (`03_eda_room_monitoring.ipynb`), ketepatan waktu dihitung per total laporan yang masuk sehingga jumlahnya bisa lebih besar daripada jumlah jadwal yang terisi. Di web, satuannya disamakan agar pemilik kafe mudah membaca.
3. **Jadwal yang belum lewat tidak dihitung terlewat**: Jadwal yang masih berjalan atau belum melewati batas toleransi keterlambatan tidak langsung dianggap terlewat.
4. **Data demo vs data asli**: Data contoh (`[Seed]`) dikecualikan secara default kecuali mode demo diaktifkan (`DEMO_MODE=true`). Jika data contoh/`[DEMO]` sedang ditampilkan, muncul label **"Data demo"**.

---

## Lampiran Teknis

### 1. EDA 1 — Pola Reservasi (`?tab=booking`)

- **Komponen UI**: `apps/web/src/features/admin/components/BookingPatternsCharts.tsx`
- **Query**: `getAdminBookingPatterns(rangeDays)` di `apps/web/src/features/admin/queries/admin-queries.ts`
- **Sumber data**: Tabel `Booking` dan `BookingRoom` (`Room`) dalam rentang hari `7`, `30`, `90`, atau semua (`0`).
- **Perhitungan & Cache**: Dihitung langsung di server menggunakan TypeScript/Prisma saat halaman dibuka (tanpa `unstable_cache`).

### 2. EDA 2 — Pola Transaksi F&B (`?tab=fnb`)

- **Komponen UI**: `apps/web/src/features/admin/components/FnbPatternsCharts.tsx`
- **Query**: `getAdminFnbPatterns(rangeDays)` di `apps/web/src/features/admin/queries/fnb-patterns.ts`
- **Sumber data**: Tabel `CashierSale` dan `CashierSaleItem` (`isVoided: false`).
- **Perhitungan & Cache**: Dihitung di server menggunakan TypeScript/Prisma dan di-cache dengan `unstable_cache` selama **3600 detik (1 jam)**.

### 3. EDA 3 — Performa Pekerja (`?tab=worker`)

- **Notebook Referensi**: `notebooks/03_eda_room_monitoring.ipynb` (Form 2) dan CSV pembanding di `notebooks/outputs/monitoring_worker_summary.csv`.
- **Arsitektur Terpisah (Query, Hitungan, Cron, UI)**:
  - **Hitungan murni**: `computeWorkerPerformanceEda()` di `apps/web/src/features/admin/services/worker-performance-eda.ts`.
  - **Job Cron & Persistensi**: `refreshWorkerPerformanceSnapshot()` di `apps/web/src/features/admin/services/worker-performance-cron.ts`.
  - **Endpoint Cron**: `GET`/`POST /api/cron/worker-performance` (`apps/web/src/app/api/cron/worker-performance/route.ts`), dilindungi `Authorization: Bearer ${CRON_SECRET}` (`timingSafeEqual`).
  - **Scheduler**: `.github/workflows/worker-performance-cron.yml` (`cron: '17 * * * *'` dan `workflow_dispatch`).
  - **Tabel Ringkasan**: `WorkerPerformanceSnapshot` (`apps/web/prisma/schema.prisma`, key `rolling_30d`). Jika pembaruan gagal, status error disimpan di `lastStatus: "FAILED"` dan `lastError` tanpa menimpa `dataJson` / `computedAt` terakhir yang valid.
  - **Query Halaman**: `getWorkerPerformanceSnapshot()` di `apps/web/src/features/admin/queries/admin-queries.ts` (hanya membaca tabel snapshot, tidak pernah menjalankan perhitungan EDA saat halaman dibuka).
  - **UI**: `apps/web/src/features/admin/components/WorkerPerformanceDashboard.tsx`.
- **Parameter dari `SystemSetting`**:
  - `monitoring_interval_minutes` (default `60`)
  - `monitoring_tolerance_minutes` (default `10`)
  - `monitoring_shift_grace_minutes` (default `15`)
- **Zona Waktu & Lintas Hari**: Seluruh pengelompokan jam menggunakan WIB (`Asia/Jakarta`, UTC+7), termasuk shift malam lintas hari (mis. `22.00–02.00 WIB` dipetakan ke jam `22.00`, `23.00`, `00.00`, `01.00`).
- **Perbedaan dengan Notebook**:
  - Notebook menghitung `tepat_waktu_f2_n`, `terlalu_awal_f2_n`, `terlambat_f2_n` per **total laporan** (`n_rep`), sedangkan `slot_dikerjakan_f2` dihitung per **slot unik** `(shift_id, slot_60m_clipped)`.
  - Implementasi web menyamakan satuan ke **per slot** dengan aturan `keep="first"` (laporan pertama secara kronologis di slot tersebut) agar kartu, grafik, dan tabel konsisten (`tepat_waktu + terlalu_awal + terlambat = pengecekan_dilakukan` dan `pengecekan_dilakukan + terlewat = total_jadwal`).
  - Persentase di web dibulatkan ke bilangan bulat terdekat (`Math.round`).

### 4. EDA 4 — Rekomendasi Voucher Pelanggan

- **Komponen UI**: `apps/web/src/features/admin/components/VoucherRecommendations.tsx`
- **Halaman & Query**: `apps/web/src/app/admin/voucher-recommendations/page.tsx` dan `getAdminVoucherRecommendations()` di `apps/web/src/features/admin/queries/admin-queries.ts`.
- **Layanan Prediksi & Review**: `apps/web/src/app/api/admin/voucher-recommendations/predict/route.ts`, `apps/web/src/features/admin/services/voucher-prediction.ts`, dan `voucher-review.ts`.
- **Catatan**: Memanggil layanan ML eksternal secara batch oleh admin, menyimpan kandidat `PENDING` dan grup kontrol `CONTROL` ke `VoucherRecommendation`.
