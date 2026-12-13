# Data Science Exploration Notebooks

Folder ini dikhususkan untuk tim **Data Science Specialist** guna melakukan analisis eksploratif data (EDA), peramalan okupansi ruangan, segmentasi pelanggan (RFM), dan evaluasi sentimen ulasan.

## Konvensi

1. Beri nama notebook dengan format nomor urut dan topik, contoh:
   - `01_eda_rooms_packages.ipynb`
   - `02_eda_booking_patterns.ipynb`
   - `03_eda_room_monitoring.ipynb`
   - `04_data_understanding_customer_behavior.ipynb`
2. Simpan artefak model atau serialisasi pipeline ke folder `services/ai/models/` (jangan commit dataset raw yang berisi informasi sensitif).
3. Gunakan koneksi PostgreSQL baca-saja (`analytics_ro`) sesuai panduan di `docs/database.md`.
4. Tulis di bagian atas setiap notebook bahwa data yang dipakai adalah **data dummy** (kecuali data ruangan dan paket dari Kaktus). Hasil EDA tidak boleh dibaca sebagai temuan bisnis Kaktus.
5. Jangan memakai data pribadi pelanggan (`customerName`, `customerPhone`); gunakan `memberId`.

## Daftar Notebook dan Pertanyaan

### `01_eda_rooms_packages.ipynb` (selesai)

| #   | Pertanyaan                                                                    |
| --- | ----------------------------------------------------------------------------- |
| 1   | Ada berapa ruangan, dan bagaimana sebaran kapasitas, fasilitas, dan harganya? |
| 2   | Berapa banyak jenis paket, dan bagaimana struktur harganya?                   |

### `02_eda_booking_patterns.ipynb` (selesai)

| #   | Pertanyaan                                                                 |
| --- | -------------------------------------------------------------------------- |
| 3   | Pada jam dan hari apa permintaan reservasi tinggi dan rendah?              |
| 4   | Berapa durasi sewa yang umum, dan ruangan mana yang paling sering dipesan? |
| 5   | Berapa proporsi reservasi yang dibatalkan atau berubah status?             |

### `03_eda_room_monitoring.ipynb`

Sumber: laporan monitoring (scan QR), jadwal shift pekerja, dan data ruangan/lokasi. Notebook ini tidak dipakai untuk pelatihan model; tujuannya menganalisis kepatuhan monitoring dan menyiapkan definisi serta metrik yang dapat ditampilkan admin pada dashboard Performa Pekerja. Notebook hanya menyajikan data pelaksanaan tugas (siapa, di mana, kapan, tepat waktu atau tidak) dan tidak memberi skor atau peringkat individu.

Acuan jadwal dari salinan form kertas: interval patroli 15 menit (form Server Operational Travel Path) atau 1 jam (form Checklist Travel Path Server); jam operasional 08.00-22.00.

| #   | Pertanyaan                                                                                                       | Tujuan                                           |
| --- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 9   | Seperti apa distribusi selisih waktu scan terhadap jadwal (tepat waktu, terlambat, terlalu awal, tidak scan)?    | Ambang kategori valid dan tidak sesuai           |
| 10  | Siapa saja staf dan bagaimana jadwal tugasnya per ruangan, dan apakah ada scan oleh staf yang tidak dijadwalkan? | Tabel referensi pencocokan jadwal                |
| 11  | Berapa proporsi laporan dengan data tidak lengkap (foto kosong, kondisi kosong, QR tidak dikenal)?               | Aturan penolakan input                           |
| 19  | Siapa yang melakukan monitoring di tiap lokasi, shift, dan jam, dan berapa banyak laporan per pekerja?           | Tampilan "siapa mengerjakan apa" untuk admin     |
| 20  | Berapa rasio tepat waktu, terlambat, terlalu awal, dan slot terlewat per pekerja?                                | Fakta kepatuhan jadwal, tanpa skor tunggal       |
| 21  | Lokasi dan jam mana yang paling sering terlewat atau terlambat dicek?                                            | Mendeteksi titik lemah operasional               |
| 22  | Bagaimana tren kepatuhan per hari dan minggu, dan metrik apa yang layak ditampilkan sebagai ringkasan admin?     | Dasar kartu ringkasan dashboard Performa Pekerja |

### `04_data_understanding_transaction_patterns.ipynb`

Tahap **data understanding** sebelum segmentasi dan klasifikasi pola pembelian untuk rekomendasi voucher. Analisis dilakukan di **level transaksi** (satu baris = satu struk `Sale`), tanpa identitas pembeli. Pendekatan tim AE: clustering transaksi dulu, lalu segmen hasilnya menjadi label klasifikasi, sehingga saat data understanding **belum ada label**. Keluaran model berupa rekomendasi; admin menerbitkan voucher secara manual. Peran DS: memahami data, membersihkan data, dan menentukan fitur yang paling relevan, terutama dari kombinasi kelompok menu dalam satu transaksi.

Sumber: `Sale`, `SaleItem`, `MenuItem` (data dummy dari seed). Kolom pribadi tidak diambil, dan `memberId` hanya dipakai sebagai kolom turunan `is_member`.

Mapping kategori ke kelompok menu (disepakati dengan AE):

| Kelompok      | Kategori                                  |
| ------------- | ----------------------------------------- |
| Kopi          | `CLASSIC`, `SIGNATURE`, `FLAVOURED_LATTE` |
| Non-kopi      | `NON_COFFEE`, `REFRESHER`, `TEA_BASED`    |
| Makanan berat | `MAIN_COURSE`, `RAMEN`, `RICE_BOWL`       |
| Snack         | `STARTER`, `APPETIZER`                    |
| Tambahan      | `EXTRAS`                                  |

| #   | Pertanyaan                                                                                                                             | Tujuan                                      |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 12  | Berapa jumlah transaksi dan item (sebelum dan sesudah cleaning), dan berapa rentang tanggalnya?                                        | Menilai kecukupan data                      |
| 13  | Bagaimana distribusi nilai transaksi, jumlah item per transaksi, dan metode pembayaran?                                                | Memahami pola dasar belanja                 |
| 14  | Bagaimana sebaran item dan pendapatan per kelompok menu?                                                                               | Dasar fitur kombinasi menu                  |
| 15  | Kombinasi kelompok menu apa yang paling sering muncul dalam satu transaksi (support dan lift)?                                         | Pola kombinasi sebagai kandidat fitur utama |
| 16  | Apakah jam, hari, dan metode pembayaran berhubungan dengan kombinasi menu?                                                             | Kandidat fitur pendukung                    |
| 17  | Fitur mana yang paling relevan untuk clustering transaksi (variansi, korelasi antar fitur, sparsity, distribusi, dan PCA eksploratif)? | Rekomendasi fitur untuk AE; tanpa label     |

**Data cleaning** (angka dari audit data; perbarui jika hasil akhir notebook berbeda):

| Masalah                                                     | Struk terdampak | Perlakuan                                 |
| ----------------------------------------------------------- | --------------- | ----------------------------------------- |
| Penulisan `paymentMethod` tidak konsisten (huruf dan spasi) | 181             | Dinormalisasi                             |
| Metode bayar `DEBIT` (di luar CASH/QRIS/TRANSFER)           | 545             | Dipertahankan sebagai metode ke-4         |
| Transaksi jam 00-05 WIB (di luar jam operasional)           | 23              | Ditandai, dikeluarkan dari analisis utama |
| Kuantitas item >= 10                                        | 42              | Ditandai, dikeluarkan dari analisis utama |
| Struk dengan 6-12 baris item                                | 68              | Dipertahankan dengan flag                 |
| Harga satuan berbeda Rp 2.000 dari harga menu saat ini      | 268             | Dipertahankan dengan flag                 |

Hasil: 3.084 transaksi menjadi 3.019 setelah cleaning.

Keluaran: tabel fitur per transaksi di `notebooks/outputs/transaction_features.csv` (semua transaksi, dengan kolom flag cleaning). Jangan di-commit jika ada pertimbangan lain dari tim.

### Pertanyaan non-notebook

| #   | Pertanyaan                               | Status                                                                                                                                                                            |
| :-- | :--------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7   | Form kertas kontrol ruangan              | Terjawab: dua form (_Server Operational Travel Path_ dan _Checklist Travel Path Server_); berisi centang per lokasi dan jam, catatan shift, nama server; tanpa kolom kondisi/foto |
| 8   | Frekuensi monitoring dan jam operasional | Terjawab: tiap 15 menit (form 1, 10.00–22.00) atau tiap 1 jam (form 2, 08.00–22.00); form acuan sistem perlu dikonfirmasi                                                         |
| 18  | (ke AE) Target klasifikasi               | Terjawab: _clustering_ transaksi dulu, lalu segmen menjadi label klasifikasi. Level analisis: per transaksi                                                                       |

## To-Do List Data Science

### Selesai

- [x] Skema database dan data dummy (dewa)
- [x] `01_eda_rooms_packages.ipynb`
- [x] `02_eda_booking_patterns.ipynb`
- [x] `03_eda_room_monitoring.ipynb`
- [x] `04_data_understanding_transaction_patterns.ipynb`

### Prioritas 1: Blocker

- [x] Tanyakan ke AE target/label klasifikasi dan level analisisnya (pertanyaan 18)
- [x] Pastikan tabel member, redeem/voucher, dan poin bisa dibaca lewat `analytics_ro`
- [x] Sepakati mapping kategori menu ke kelompok menu dengan AE (termasuk letak pastry)
- [ ] Rapikan notebook 02: gunakan `ANALYTICS_DATABASE_URL`, bersihkan path lokal dari output

### Prioritas 2: Notebook 04 (data understanding)

- [ ] Gathering `Sale`, `SaleItem`, `MenuItem`, member, dan voucher/redeem; assessing dan cleaning
- [ ] Buat tabel mapping kategori ke kelompok menu dan gabungkan varian Reguler/Large
- [ ] Analisis pertanyaan 12-16, lalu bangun fitur kandidat per transaksi dan per pelanggan
- [ ] Analisis relevansi fitur (pertanyaan 17) dan tulis rekomendasi fitur untuk AE
- [ ] Simpan tabel fitur kandidat di tempat yang bisa dibaca AE, dengan penjelasan kolom
- [ ] Siapkan tabel fitur kandidat per transaksi dan lakukan seleksi fitur tanpa label (variansi, korelasi, sparsity)
- [ ] Setelah AE selesai clustering, cek fitur mana yang membedakan segmen (opsional)

### Prioritas 3: Notebook 03 (monitoring)

- [ ] Kerjakan pertanyaan 9-11 setelah data scan dan jadwal staf tersedia
- [ ] Rumuskan ambang validasi waktu bersama AE dan dokumentasikan di `docs/`

### Prioritas 4: Pengujian dan dokumentasi

- [ ] Periksa ketepatan data dan hasil (konsistensi total transaksi, poin, distribusi dummy vs sample asli)
- [ ] Tulis kesimpulan dan rekomendasi di tiap notebook
- [ ] Catat hasil uji di spreadsheet bersama dan GitHub Issues

## Tambahan dari Dewa

Integrasi temuan EDA ke dashboard web `/admin/analytics` (`apps/web`):

- **Struktur 3 Sub-menu**:
  - **Pola Reservasi** (porting logika `02_eda_booking_patterns.ipynb`, query live PostgreSQL WIB dengan filter 7/30/90 hari/Semua, 4 KPI, insight otomatis jam sepi & jam sibuk, serta grafik berlabel bahasa Indonesia).
  - **Pola Transaksi F&B** (porting logika `04_data_understanding_transaction_patterns.ipynb` ke `apps/web/src/features/admin/queries/fnb-patterns.ts` dengan cache server 1 jam via `unstable_cache`, normalisasi `paymentMethod`, pengecualian transaksi jam 00-05 WIB dan item `quantity >= 10` sehingga 3.084 -> 3.019 transaksi normal, serta ringkasan bundling tanpa tabel support/lift/PCA mentah).
  - **Performa Pekerja** (placeholder _segera hadir_ untuk calon metrik dari `03_eda_room_monitoring.ipynb`).
- **Catatan Pemeliharaan Notebook**: Jangan menghapus sel atau data pada notebook EDA yang sudah ada saat melakukan pembaruan, karena sebagian data dan fitur dipakai untuk pelatihan model.
