# Laporan Audit Menyeluruh & Dokumentasi Perbaikan Aplikasi Web Kaktus Coffee

Dokumen ini merangkum hasil audit menyeluruh (performa, fungsionalitas/bug bisnis, keamanan, pengalaman pengguna untuk peran Customer/Member, Admin, dan Worker, serta kebersihan teks antarmuka) beserta seluruh perbaikan yang telah diterapkan pada `apps/web`.

---

## 1. Keputusan Bisnis & Operasional yang Diterapkan

- **Alamat Resmi**: `Jl. Gondang Raya No.4-5, RT.08/RW.63, Kentungan, Condongcatur, Kec. Depok, Kabupaten Sleman, Daerah Istimewa Yogyakarta 55283`
- **Jam Operasional Kafe**: `08.00–23.00 WIB`
- **Jam Reservasi Ruangan**: `08.00–21.00 WIB` (pilihan jam fleksibel per jam, batas selesai maksimal `21:00 WIB` divalidasi di UI dan server)
- **Kasir Admin (`/admin/kasir`)**: Diposisikan sebagai **Catat Transaksi F&B** (_Mini POS_ ringan tanpa cetak struk fisik) yang otomatis mencatat poin loyalty member (`SALE_COMPLETED`)
- **Rekomendasi Voucher AI (`/admin/analytics`)**: Persetujuan admin (`APPROVED`) secara atomik menerbitkan `VoucherRedemption` aktif (`KAI-...`) ke akun member terkait agar langsung muncul di `/profil`
- **Batasan Ruang Lingkup**: Tab **Performa Pekerja** (`apps/web/src/features/admin/components/WorkerPerformancePlaceholder.tsx`) dibiarkan utuh tanpa perubahan untuk pengerjaan terpisah

---

## 2. Ringkasan Perbaikan per Fase

### Fase 1 — Bug Kritis Bisnis, Keamanan & Keandalan

1. **Catat Transaksi F&B (Mini POS) & Poin Loyalty**:
   - Transaksi kasir yang melibatkan member otomatis menambahkan poin `PointLedger` (`SALE_COMPLETED`) dengan `points_multiplier_idr` seragam dari database.
   - Pencocokan nomor HP lintas format (`08...`, `628...`, `+628...`) diseragamkan melalui `src/lib/phone.ts` pada Kasir POS dan Login.
   - Pembuatan nomor transaksi (`receiptNumber`) memakai tanggal WIB.
   - Warna pesan error di `PosForm` diperbaiki menjadi merah dan label tombol menjadi **"Simpan Transaksi"**.
2. **Aktivasi Pengaturan Sistem (`/admin/pengaturan`)**:
   - `hold_duration_minutes`, `admin_whatsapp_number`, dan `points_multiplier_idr` dibaca secara dinamis melalui `src/lib/system-settings.ts` (bukan nilai statis).
   - Validasi input per-key, penanganan `try/catch`, dan revalidasi cache ditambahkan pada action pengaturan.
   - 6 key internal khusus worker (`worker_*`, `cafe_*`) disaring agar tidak tampil di halaman `/admin/pengaturan`.
3. **Validasi Shift & Keamanan Sesi Worker**:
   - Shift `"Patroli umum"` (`roomId: null`) diakui valid untuk seluruh ruangan aktif, dan shift berurutan (_back-to-back_) memprioritaskan shift yang sedang berjalan (`src/features/worker/shift-validation.ts`).
   - Validasi status `user.isActive` di database diterapkan pada sesi aktif (`src/lib/auth.ts`).
4. **Penerbitan Voucher Otomatis dari Rekomendasi AI**:
   - `reviewVoucherRecommendationAction` mengklaim status `PENDING` secara atomik di dalam `$transaction` lalu menerbitkan `VoucherTier` & `VoucherRedemption` (`KAI-...`) sesuai judul, nominal diskon, dan masa berlaku hasil review admin.
   - Guard ditambahkan di `create-booking.ts` agar voucher non-diskon (`value <= 0`) tidak dapat hangus sebagai potongan Rp 0 pada booking ruangan.
5. **Koreksi Status, Timezone WIB & Error Handling**:
   - Batas hari dan bulan di query admin menggunakan zona waktu WIB (`src/features/admin/queries/admin-queries.ts`).
   - `customer-queries.ts` meneruskan `hasPaid` ke `getEffectiveBookingStatus` agar booking `HOLD` ber-DP tidak tampil `EXPIRED` di `/riwayat`.
   - Nama pengulas tamu (`rev.reviewerName`) diperbaiki di `/menu` & `/menu/[id]`, fallback aman ditambahkan di `/profil`, error auto-login ditangani di `/register`, umpan balik error ditampilkan pada aksi admin & CRUD ruangan/add-on, dan bug double `"WIB WIB"` di Analytics dihapus.

### Fase 2 — Optimasi Performa & Struktur Layout

- **Eliminasi Remount & Optimasi CSS Mobile**:
  - Menghapus root `src/app/template.tsx` agar shell navigasi (`AdminSidebar`, `AppHeader`, `BottomNav`, `WorkerProtectedLayout`) tidak remount setiap pindah halaman.
  - Menghapus duplikasi `.kaktus-botanical`, nested `<main>`, dan mengganti `background-attachment: fixed` agar scroll mobile lebih ringan.
- **Efisiensi Query, Index Database & Caching**:
  - Menghapus pemanggilan `getAdminResources()` yang tidak terpakai di `/admin/denah`.
  - Membatasi query di `getWorkerData()`, `/ulasan`, `getCustomerBookings()`, dan `/admin/monitoring`.
  - Menambahkan **9 index performa** pada `apps/web/prisma/schema.prisma` beserta file migrasi `apps/web/prisma/migrations/20261212220000_add_performance_indexes/migration.sql`.
  - Menambahkan caching (`revalidateTag("catalog-master")`) serta filter & pencarian sisi klien (`MenuCatalogClient`) pada `/menu`.
  - Migrasi tampilan gambar ruangan & galeri ke `next/image` (preview blob kamera pada `LiveCameraCapture.tsx` tetap menggunakan `<img>`).

### Fase 3 — Peningkatan Pengalaman Pengguna (UX) per Peran

- **Customer & Member**:
  - Melepas batasan lebar `max-w-[390px]` agar responsif penuh di berbagai ukuran ponsel.
  - Menyeragamkan `AppHeader` di `/ulasan`, `/reservasi/cek`, dan `/profil`.
  - Pembaruan `BookingWizard`: slot jam fleksibel `08.00–21.00 WIB`, input jumlah tamu (`guestCount`) sesuai kapasitas ruangan, pencegahan slot lama bocor saat ganti tanggal/error, dan stepper `"03 Konfirmasi"`.
  - Pembaruan `BookingDetailView`: menampilkan nominal terbayar & sisa tagihan, rincian add-on/F&B, jumlah tamu aktual, tombol salin kode booking (`CopyCodeButton`), konsistensi `effectiveTotal` pada link WhatsApp, dan menyembunyikan tombol riwayat bagi tamu belum login.
  - Penambahan tombol salin kode voucher & info `expiresAt` di `/profil`, toggle lihat/sembunyikan kata sandi (`PasswordInput`) pada form auth, serta pengurangan CTA duplikat di Beranda.
- **Admin**:
  - Pembenahan struktur grup `AdminSidebar` dan drawer mobile, serta penambahan _empty state_ pada `DataTable`.
  - `MenuAndFnbCrudPanel`: dropdown 12 kategori kanonik (selaras dengan DB & klasifikasi ML voucher), pencarian & filter kategori, input foto, serta auto-scroll saat edit.
  - `PosForm`: pencarian menu, filter kategori, ringkasan keranjang, dan label metode pembayaran yang jelas.
  - Peningkatan halaman `/admin/monitoring` (status AC/tanaman/catatan & filter status terjaga saat ganti bulan), `/admin/member` (pencarian member), `/admin/ulasan` (filter & hapus ulasan spam), `/admin/jadwal` (fetch bulan dinamis via `/api/admin/shifts` & auto-refresh), klik langsung pada alert `urgentHolds`, serta penghapusan route mati `/admin/jadwal-assign`.
- **Worker**:
  - Indikator tab aktif (`WorkerNav`), perbaikan tumpang tindih `sticky top-0` di desktop, bottom nav responsif, penggunaan `<StatusBadge>` di `/worker/jadwal`, akurasi rentang `"Shift 7 hari"`, reset `MonitoringForm` pasca-kirim, navigasi `<Link>` pada `WorkerScanFlow`, serta penghapusan halaman duplikat `/worker/dashboard`.

### Fase 4 — Pembersihan Teks, Jargon Teknis & Alamat Resmi

- Penyeragaman alamat resmi Sleman/Yogyakarta, jam operasional, dan jam reservasi di Beranda dan `/ulasan`.
- Pembersihan seluruh jargon teknis/developer (`CRUD`, `cache`, `dihitung ulang di server`, `divalidasi di server`, nama model AI/CV mentah, raw token QR, key `snake_case`, serta raw enum `MEMBER`/`BOOKING_CONFIRMED`/`VOUCHER_REDEEMED`) menjadi bahasa Indonesia ramah pengguna.
- Kartu debug _"Pemetaan item POS"_ di `VoucherRecommendations.tsx` dipindahkan ke panel lipat (_collapsible_).
- Nama konfigurasi ruangan di `prisma/seed.ts` dirapikan tanpa akhiran `" Configuration"` secara idempoten.

---

## 3. Catatan Migrasi untuk Rekan Tim

Pembaruan ini menyertakan migrasi Prisma baru:

- `apps/web/prisma/migrations/20261212220000_add_performance_indexes/migration.sql`

Setelah melakukan `git pull origin main`, pastikan PostgreSQL aktif lalu jalankan:

```bash
pnpm --filter web exec prisma migrate deploy
pnpm --filter web exec prisma generate
```

Jika ingin memperbarui nama konfigurasi ruangan dari seed terbaru (opsional, idempoten):

```bash
pnpm prisma:seed
```

---

## 4. Hasil Verifikasi

| Pemeriksaan                                                                          | Perintah                                               | Hasil                                                               |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------- |
| Validasi Schema Prisma                                                               | `pnpm --filter web exec prisma validate`               | Lulus                                                               |
| Pemeriksaan Tipe TypeScript                                                          | `pnpm --filter web exec tsc --noEmit`                  | Lulus (0 error)                                                     |
| Linting ESLint                                                                       | `pnpm --filter web lint`                               | Lulus (0 warning, 0 error)                                          |
| Unit & Logic Tests (`phase1`, `phase2-3`, `voucher-*`, `transaction-voucher`, `geo`) | `pnpm --filter web exec tsx --test ...`                | Lulus (27/27 passed; 1 test `TEST_REAL_AI_OUTAGE` opsional di-skip) |
| Python AI Voucher Tests                                                              | `pytest services/ai/tests/test_transaction_voucher.py` | Lulus (4/4 passed)                                                  |
