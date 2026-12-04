# Data Science Exploration Notebooks

Folder ini dikhususkan untuk tim **Data Science Specialist** guna melakukan analisis eksploratif data (EDA), peramalan okupansi ruangan, segmentasi pelanggan (RFM), dan evaluasi sentimen ulasan.

## Konvensi

1. Beri nama notebook dengan format nomor urut dan topik, contoh:
   - `01_eda_booking_patterns.ipynb`
   - `02_occupancy_forecasting.ipynb`
   - `03_customer_segmentation_rfm.ipynb`
2. Simpan artefak model atau serialisasi pipeline ke folder `services/ai/models/` (jangan commit dataset raw yang berisi informasi sensitif).
3. Gunakan koneksi PostgreSQL baca-saja (`analytics_ro`) sesuai panduan di `docs/database.md`.

## Daftar Notebook dan Pertanyaan EDA

### `01_eda_rooms_packages.ipynb`

Sumber: tabel ruangan dan paket (data dari Kaktus).

| #   | Pertanyaan                                                                                                   | Tujuan                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| 1   | Ada berapa ruangan, dan bagaimana sebaran kapasitas, fasilitas, dan harganya?                                | Dasar katalog dan jadwal; rentang harga menentukan nilai transaksi dummy yang wajar        |
| 2   | Berapa banyak jenis paket (ruangan saja, FNB inclusive 5%/10%, kolaborasi), dan bagaimana struktur harganya? | Menentukan apakah poin dihitung dari total tagihan, harga sewa saja, atau tergantung paket |

### `02_eda_booking_patterns.ipynb`

Sumber: tabel reservasi.

| #   | Pertanyaan                                                                                     | Tujuan                                                                      |
| --- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 3   | Pada jam dan hari apa permintaan reservasi tinggi dan rendah (jam, hari kerja vs akhir pekan)? | Data dummy punya pola waktu realistis, sehingga uji bentrok jadwal bermakna |
| 4   | Berapa durasi sewa yang umum, dan ruangan mana yang paling sering dipesan?                     | Menentukan granularitas slot dan logika validasi bentrok                    |
| 5   | Berapa proporsi reservasi yang dibatalkan atau berubah status (pending, terkonfirmasi, batal)? | Memastikan dummy mewakili semua status untuk skenario uji verifikasi admin  |

### `03_eda_member_and_room_monitoring.ipynb`

Sumber: tabel member, kunjungan, transaksi, laporan scan QR, dan jadwal staf.

| #   | Pertanyaan                                                                                                       | Tujuan                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 6   | Bagaimana distribusi frekuensi kunjungan dan nilai transaksi per pelanggan dalam sample 10 member?               | Landasan aturan poin dan opsi redeem                                       |
| 9   | Seperti apa distribusi selisih waktu scan terhadap jadwal (tepat waktu, terlambat, terlalu awal, tidak scan)?    | Menentukan ambang kategori valid dan tidak sesuai pada modul validasi staf |
| 10  | Siapa saja staf dan bagaimana jadwal tugasnya per ruangan, dan apakah ada scan oleh staf yang tidak dijadwalkan? | Tabel referensi untuk pencocokan jadwal                                    |
| 11  | Berapa proporsi laporan dengan data tidak lengkap (foto kosong, kondisi kosong, QR tidak dikenal)?               | Aturan penolakan input dan kualitas data di dashboard Head Area            |

> Jika terlalu padat, pecah menjadi `03_eda_member_visits` (pertanyaan 6) dan `04_eda_room_monitoring` (pertanyaan 9, 10, 11).

### Pertanyaan non-notebook (ditanyakan ke Kaktus/tim)

Jawabannya dicatat di `docs/` atau sebagai asumsi di bagian atas notebook 03.

| #   | Pertanyaan                                                                                                             | Dipakai untuk                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 7   | Seperti apa form kertas kontrol ruangan yang dipakai sekarang (kolom, jenis kondisi, satuan waktu, lokasi)?            | Skema data laporan monitoring dan form digital |
| 8   | Berapa frekuensi monitoring yang diharapkan per ruangan dan per staf (misalnya tiap satu jam), dan jam operasionalnya? | Ambang "tepat waktu" pada pertanyaan 9         |

## To-Do List Data Science

### Prioritas 1: Blocker (kerjakan dulu)

- [ ] Konfirmasi ke PIC Kaktus (Ridho Ibrahim) data apa yang benar-benar tersedia: sample 10 member, riwayat kunjungan/transaksi, dan form kontrol ruangan (project plan dan use case belum sejalan soal ini)
- [ ] Jawab pertanyaan 7 dan 8 (form kertas dan frekuensi monitoring), lalu catat hasilnya di `docs/`
- [ ] Pastikan akses PostgreSQL `analytics_ro` berfungsi dan tabel dummy sudah ada (koordinasi dengan FS)
- [ ] Sepakati skema tabel dengan FS dan AE: ruangan, paket, reservasi, member, transaksi, kunjungan, jadwal staf, laporan scan

### Prioritas 2: Notebook dengan data yang sudah ada

- [ ] `01_eda_rooms_packages.ipynb` (pertanyaan 1-2)
- [ ] `02_eda_booking_patterns.ipynb` (pertanyaan 3-5)
- [ ] Buat atau perbaiki generator data dummy reservasi agar mengikuti pola dari notebook 02 (jam ramai, durasi, proporsi status)

### Prioritas 3: Aturan poin dan validasi (dikerjakan bersama FS dan AE)

- [ ] `03_eda_member_and_room_monitoring.ipynb`: pertanyaan 6 dulu (dasar aturan poin), lalu 9-11 setelah data scan tersedia
- [ ] Rumuskan aturan poin (nilai per poin, apakah paket kolaborasi dapat poin, syarat redeem), lalu simulasikan poin per pelanggan per bulan
- [ ] Rumuskan aturan validasi staf bersama AE: toleransi waktu, kategori valid/terlambat/tidak sesuai/staf tidak dijadwalkan
- [ ] Dokumentasikan kedua aturan di `docs/`

### Prioritas 4: Pengujian dan dokumentasi (minggu terakhir)

- [ ] Uji data dan poin: redeem melebihi saldo, riwayat kosong, ID pelanggan ganda
- [ ] Bandingkan distribusi data dummy dengan sample asli (statistik ringkas, pola waktu, rentang nilai)
- [ ] Catat hasil uji di spreadsheet bersama dan GitHub Issues
- [ ] Rapikan notebook (urutan sel, kesimpulan di tiap notebook) dan ikut menulis panduan penggunaan

### Opsional

- [ ] Eksplorasi struktur data member di POS dan kelayakan pemetaannya ke tabel membership web
