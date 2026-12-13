# Panduan Handoff Frontend (Kaktus Coffee Place)

Dokumen ini menjadi acuan wajib saat merombak tampilan (UI/UX) agar **fitur bisnis, tombol aksi, validasi, dan hak akses** tidak hilang atau rusak.

---

## 1. Hak Akses & Autentikasi (Wajib Dipertahankan)

1. **Tamu (Public)**
   - Dapat mengakses `/`, `/menu`, `/menu/[id]`, `/reservasi`, `/reservasi/[code]`, `/reservasi/cek`, `/ulasan`, `/login`, `/register`.
   - Tidak boleh mengakses `/admin/*`, `/worker/*`, atau endpoint internal admin/worker.
2. **Member (Customer Login)**
   - Semua akses tamu + `/profil` (lihat/tukar poin, voucher) dan `/riwayat` (riwayat reservasi sendiri).
3. **Worker**
   - Login khusus melalui `/worker/login`.
   - **Wajib**: verifikasi password dulu sebelum cek role, dan akun `ADMIN` / `MEMBER` yang mencoba login di `/worker/login` harus ditolak dengan pesan error umum tanpa membuat sesi.
   - Rute worker: `/worker`, `/worker/jadwal`, `/worker/scan`, `/worker/monitoring`.
4. **Admin**
   - Seluruh rute `/admin/*` dan server action / API admin wajib mengecek sesi role `ADMIN` di server.
5. **Cron Endpoints**
   - `/api/cron/expire-holds` dan `/api/cron/worker-performance` wajib dilindungi `Authorization: Bearer ${CRON_SECRET}`.

---

## 2. Alur & Validasi Wajib per Halaman

### A. Reservasi Online Customer (`/reservasi`, `/reservasi/[code]`, `/reservasi/cek`)

- **Aturan Ruangan (UI & Server)**:
  - `GKR` berdiri sendiri, tidak boleh digabung dengan ruangan lain.
  - Lantai 2 (`R1 Saguaro`, `R2 Parodia`, `R3 Opuntia`): boleh `R1`, `R2`, `R3`, `R1+R2`, `R2+R3`, `R1+R2+R3`. **Dilarang `R1+R3` tanpa `R2`**.
- **Aturan Jadwal & Anti Double Booking**:
  - Jam operasional `08:00–21:00 WIB`, jam selesai > jam mulai.
  - Booking gabungan harus memblokir seluruh ruangan penyusunnya; pencegahan double booking dijaga di level transaksi & exclusion constraint DB.
- **Hold & WhatsApp**:
  - Slot di-`HOLD` 45 menit (`SystemSetting`).
  - Tombol **Chat Admin via WhatsApp** wajib mengirim teks UTF-8 dengan `encodeURIComponent` (kode booking, no. invoice, nama, no. HP, ruangan, jadwal, add-on, total) tanpa karakter emoji rusak.
- **Pilihan Aktif**:
  - Semua ruangan dan add-on aktif harus tetap tampil penuh (tidak boleh terpotong pagination).

### B. Admin — Daftar & Detail Reservasi (`/admin`, `/admin/reservasi`, `/admin/reservasi/[id]`)

- **Daftar `/admin/reservasi`**:
  - Urutan default: `createdAt desc` (waktu pemesanan terbaru).
  - Pencarian berdasarkan **ID reservasi (`Booking.code`)** — tidak peka huruf besar/kecil, abaikan spasi, mendukung sebagian kode.
  - **DILARANG menaruh tombol Konfirmasi cepat** di dashboard `/admin` atau tabel `/admin/reservasi` (cukup tombol **Detail**).
  - **Tombol Batal cepat** wajib menolak booking yang sudah ada pembayaran (`paidTotal > 0` atau Payment `PAID`) dan mengarahkan admin ke halaman detail.
  - Penanda khusus untuk `HOLD` yang sudah ada pembayaran (tidak otomatis kedaluwarsa).
- **Detail `/admin/reservasi/[id]`**:
  - **Konfirmasi (`HOLD -> CONFIRMED`)**: hanya aktif dan diizinkan di server jika sudah lunas (`paidTotal >= total`, tidak ada DP).
  - **Edit pesanan**: ruangan, jadwal, add-on, jumlah orang, paket F&B, item F&B manual, mode service (`5%` / `10%`), catatan.
    - Total langsung dihitung otomatis di UI memakai fungsi yang sama dengan server (`booking-pricing.ts`).
    - **Snapshot harga**: ruangan (`BookingRoom.hourlyRate`), add-on (`BookingAddon`), dan paket (`BookingFnbItem`) lama tetap memakai harga saat dipesan; harga terbaru hanya untuk item baru.
    - **Item F&B manual**: fitur saran/autocomplete menu aktif (filter client-side tanpa query per ketikan), harga >= 0, jumlah >= 1, tetap bisa ketik manual jika tidak ada di menu.
    - **Service**: `5%` (QR meja) atau `10%` (dilayani penuh), dihitung **hanya dari subtotal F&B**.
    - **Total manual**: admin dapat override total akhir dengan alasan wajib (tidak boleh < 0) atau kembali ke hitung otomatis; beri peringatan jika item berubah setelah total manual diset.
    - **Booking lama**: jika ruangan & jadwal tidak diubah, `roomSubtotal` tersimpan harus dipertahankan.
  - **Perpanjang HOLD** & tombol **Kirim Rincian ke WhatsApp**.
  - **Pembayaran & Pembalik**:
    - Catat metode (`CASH`, `DEBIT`, `QRIS`, `TRANSFER`) dan waktu bayar.
    - **Entri pembalik**: wajib merujuk pembayaran asal, tidak boleh melebihi sisa yang belum dibalik, ditolak untuk `CANCELLED` / `EXPIRED` / sudah refund. `CONFIRMED` yang menjadi kurang bayar tetap `CONFIRMED` dengan status "Kurang Bayar".
  - **Edit & Refund setelah `CONFIRMED`**:
    - Batas **H-1 pukul 23:59 WIB** (dicek di server). Lewat batas itu, edit dan refund ditolak.
    - Refund juga tersedia untuk `HOLD` yang sudah berbayar (melepas slot dan mencatat refund sebesar pembayaran bersih).
    - Poin member diberikan saat `CONFIRMED` (lunas) dan ditarik kembali saat refund.
  - **Riwayat Perubahan**: setiap perubahan tersimpan di `BookingLog`.
- **Booking Offline**:
  - Mendukung gabungan ruangan, total otomatis + total manual, saran menu F&B, metode bayar wajib, dan validasi ruangan/jadwal sama seperti online.

### C. Admin — Master Data, Kasir, Jadwal, Member, Ulasan

- **Larangan Hapus Permanen**: Tidak ada hapus permanen untuk booking, pembayaran, riwayat, poin, menu, ruangan, add-on, atau paket — gunakan nonaktif (`isActive: false`). Item nonaktif tetap tampil di riwayat/transaksi lama, tapi tidak muncul di pilihan transaksi baru.
- **Menu & Paket F&B (`/admin/menu`)**: Tambah, ubah, nonaktifkan; kategori harus selaras dengan kategori ML.
- **Ruangan (`/admin/ruangan`)**: Ubah harga, kapasitas, status aktif, upload/hapus foto ke Supabase Storage (validasi tipe & ukuran di server; endpoint `/api/rooms/photo/[...key]` hanya prefix `rooms/`).
- **Kasir (`/admin/kasir`) & Transaksi (`/admin/transaksi`)**:
  - Metode bayar wajib mendukung `CASH`, `QRIS`, `TRANSFER`, `DEBIT`.
  - Semua menu aktif tidak boleh terpotong pagination.
  - **Void kasir**: wajib alasan, tidak bisa void 2x, transaksi void keluar dari laporan penjualan, dan jika poin hasil transaksi sudah dipakai, saldo poin boleh minus (dengan peringatan di dialog konfirmasi).
- **Jadwal Worker (`/admin/jadwal`)**:
  - Tambah, edit (cek bentrok ruangan & worker; ditolak mengubah worker/ruangan/jam jika shift sudah memiliki laporan monitoring), hapus shift.
- **Monitoring & Analitik (`/admin/monitoring`, `/admin/analytics`)**:
  - Validasi/audit laporan, reset ringkasan AI.
  - Tab **Performa Pekerja** (`?tab=worker`) wajib hanya membaca `WorkerPerformanceSnapshot` (`getWorkerPerformanceSnapshot()`), jangan menghitung EDA saat halaman dibuka.
- **Rekomendasi Voucher (`/admin/voucher-recommendations`)**:
  - Tombol Setujui dan Tolak harus langsung memproses aksi tanpa perlu klik Ubah terlebih dahulu.
- **Member (`/profil`)**:
  - Tukar poin wajib menolak jika saldo tidak cukup (termasuk saat saldo minus).

---

## 3. Daftar Dialog Konfirmasi Wajib

Setiap aksi destruktif/sensitif berikut **wajib** memiliki dialog konfirmasi sebelum mengeksekusi server action/API:

1. Batal reservasi
2. Refund pembayaran reservasi
3. Void transaksi kasir (sertakan peringatan jika saldo poin member bisa menjadi minus)
4. Hapus shift worker
5. Reset ringkasan AI monitoring
6. Nonaktifkan worker / menu / paket / ruangan / add-on
7. Tukar poin member
