# Data Card: Database Kaktus Coffee Place

**Terakhir diperbarui:** 3 Desember 2026
**Cakupan:** perubahan database dan seeder dari sesi sebelumnya dan sesi ini, dataset dummy untuk segmentasi pelanggan, serta catatan untuk tim fullstack.

> Seluruh data hasil seeder adalah **data dummy**. Nama, nomor HP, email, transaksi, poin, dan laporan patroli semuanya fiktif. Jangan menjalankan seeder pada database produksi (lihat bagian 8).

## 1. Ringkasan

| Hal                 | Isi                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Database            | PostgreSQL, diakses lewat Prisma (`apps/web/prisma/schema.prisma`)                                                                   |
| Seeder              | `apps/web/prisma/seed.ts` (idempotent, `pnpm prisma:seed`)                                                                           |
| Ekspor dataset      | `apps/web/scripts/export-sales.ts` (`pnpm export:sales`)                                                                             |
| Migrasi terbaru     | `20261202191454_points_from_rupiah_and_voucher_recommendation`                                                                       |
| Tujuan data science | Segmentasi pelanggan berdasarkan perilaku pembelian (clustering), klasifikasi perilaku per segmen, lalu rekomendasi voucher ke admin |

Alur target modul data science:

```
Sale + SaleItem + MenuItem.category
        │  (pnpm export:sales)
        ▼
CSV mentah ──► preprocessing & encoding manual (tim data)
        ▼
Clustering (segmentasi) ──► Klasifikasi (prediksi perilaku)
        ▼
VoucherRecommendation (status PENDING)
        ▼
Admin APPROVE ──► VoucherRedemption + PointLedger (poin berkurang)
```

## 2. Riwayat perubahan

### 2.1 Sesi sebelumnya

| Commit    | Perubahan                                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| `cef7df3` | Update skema sesuai referensi tim (`feat(db): update skema sesuai jikri`)                                   |
| `9515731` | `roomBySlug` dideklarasikan sebelum seed konfigurasi ruangan (memperbaiki bug "used before initialization") |
| `ccb8c4b` | Data demo klasifikasi AI pada laporan patroli                                                               |

Detail klasifikasi AI pada `MonitoringReport`:

- Enum baru `CleanlinessStatus`: `CLEAN`, `MERAGUKAN`, `MESSY`.
- Kolom baru (semuanya nullable): `aiStatus`, `aiProbMessy` (Float), `aiModelName`.
- `createdAt` memakai `@db.Timestamptz(3)`; ada index `(workerId, createdAt)`, `(roomId, createdAt)`, `(shiftId, createdAt)`.
- Hasil AI hanya ada jika foto dikirim ke endpoint `/room-cleanliness/predict`. Jika tidak ada foto atau layanan CV error, `aiStatus` bernilai `null`.
- Nama model dari kode AI: `kaktus_efficientnetv2b0`.
- Pada seed, `photoUrl` diisi path placeholder (`/demo/patrol/<ruangan>-<status>.jpg`) hanya untuk laporan yang punya `aiStatus`. File gambar placeholder itu tidak benar-benar ada, jadi gambar akan rusak jika frontend menampilkannya.

### 2.2 Sesi ini

**Schema (migrasi `20261202191454`)**

- `PointReason` ditambah `SALE_COMPLETED`.
- `PointLedger` ditambah `saleId` (relasi ke `Sale`), index `saleId`, dan dua unique constraint: `(bookingId, reason)` dan `(saleId, reason)`.
- Enum baru `RecommendationStatus`: `PENDING`, `APPROVED`, `REJECTED`.
- Tabel baru `VoucherRecommendation` (lihat bagian 5).
- `SaleItem` ditambah index `menuItemId` (mempercepat ekspor per kategori).

**Seeder**

- `points_multiplier_idr` menjadi `1000`; `points_earn_percentage` dihapus (tidak pernah dipakai).
- Saldo awal member dummy dan `pointCost` voucher dikali 10 (bagian 3).
- Poin booking dihitung `floor(total / 1000)`, dibaca dari setting, bukan angka tetap di kode.
- Pembersihan data demo diperluas: `Sale` berprefix `DEMO-`, ledger ber-ID `demo-pl-*`, rekomendasi ber-ID `demo-rec-*`.
- Ditambah 500 member dummy, 3.084 transaksi `Sale`, dan 24 rekomendasi voucher contoh (bagian 4 dan 5).
- Contoh dari spesifikasi: struk `DEMO-EX-0001` (2x Kaktus Creamy Latte, Rp 58.000) menghasilkan 58 poin. Sudah diverifikasi di database.

**Hasil seed terakhir (dari console)**

| Hal                                      | Jumlah                                  |
| ---------------------------------------- | --------------------------------------- |
| Member awal (admin, worker, member lama) | 1 admin, 4 worker, 12 member            |
| Member massal                            | 500                                     |
| Sale                                     | 3.084 (463 tamu, sekitar 15%)           |
| Item penjualan (`SaleItem`)              | 6.532                                   |
| Rekomendasi voucher                      | 24 (17 pending, 4 approved, 3 rejected) |
| Booking demo                             | 15, dengan 4 voucher redemption         |

Jumlah baris ledger dicetak seeder di console dan bisa sedikit berbeda antar run; jangan dijadikan angka tetap.

**Verifikasi setelah seed**

- Ekspor CSV: 6.532 baris data + 1 baris header, cocok dengan jumlah `SaleItem`.
- Struk `DEMO-EX-0001`: total 58.000, satu baris `SALE_COMPLETED` dengan delta 58.
- Saldo poin negatif: 0 user (setelah perbaikan saldo awal member lama, lihat 6.2).

## 3. Sistem poin

Saldo poin **tidak disimpan di tabel `User`**. Saldo = `SUM(delta)` dari `PointLedger` per user.

| Sumber                 | Aturan                                                                     | `reason`                   | Referensi      |
| ---------------------- | -------------------------------------------------------------------------- | -------------------------- | -------------- |
| Booking `COMPLETED`    | `floor(total / 1000)`, dasar = total setelah diskon voucher. Hanya member. | `BOOKING_COMPLETED`        | `bookingId`    |
| Pembelian F&B (`Sale`) | `floor(total / 1000)`. Hanya jika `memberId` terisi.                       | `SALE_COMPLETED`           | `saleId`       |
| Tukar voucher          | `-pointCost`                                                               | `VOUCHER_REDEEMED`         | `redemptionId` |
| Saldo awal data lama   | nilai positif                                                              | `MIGRATION_INITIAL_POINTS` | tidak ada      |
| Koreksi, refund, void  | positif atau negatif                                                       | `ADJUSTMENT`               | opsional       |

Contoh: pembelian Rp 58.000 menghasilkan 58 poin; booking selesai Rp 120.000 menghasilkan 120 poin.

**Aturan ledger**

- Jangan mengubah atau menghapus baris ledger lama. Koreksi dilakukan dengan baris `ADJUSTMENT` baru.
- Unique constraint mencegah satu booking atau satu sale memberi poin dua kali untuk alasan yang sama. Insert kedua gagal dengan error Prisma `P2002`; backend harus menanganinya sebagai "sudah diberi poin".
- Karena `(bookingId, reason)` unik, satu booking hanya bisa punya satu baris `ADJUSTMENT`. Jika refund parsial bisa terjadi lebih dari sekali pada booking yang sama, pendekatan ini perlu ditinjau.

**Katalog voucher (`VoucherTier`), setelah dikali 10**

| Tier                     | Nilai      | Biaya poin | Setara belanja | Imbal balik |
| ------------------------ | ---------- | ---------- | -------------- | ----------- |
| Free Kaktus Creamy Latte | Rp 29.000  | 1.000      | Rp 1.000.000   | 2,9%        |
| Diskon Rp 25.000         | Rp 25.000  | 2.000      | Rp 2.000.000   | 1,25%       |
| Diskon Rp 50.000         | Rp 50.000  | 4.000      | Rp 4.000.000   | 1,25%       |
| Diskon Rp 100.000        | Rp 100.000 | 7.500      | Rp 7.500.000   | 1,33%       |

Harga tier dikali 10 supaya biaya belanja per voucher sama dengan laju poin lama (Rp 10.000 = 1 poin). Ini asumsi default yang masih perlu dikonfirmasi pemilik bisnis (bagian 7, #7). Dengan laju baru, voucher terasa jauh lebih sulit dicapai.

## 4. Dataset segmentasi pelanggan

### 4.1 Sumber

Tabel `Sale` (header transaksi), `SaleItem` (baris item), dan `MenuItem.category`. Tidak ada tabel khusus dataset; semua fitur dihitung dari ketiga tabel itu.

### 4.2 Fitur kategorikal

Fitur adalah **12 kategori menu apa adanya** (`MenuItem.category`). Tidak ada pengelompokan di database maupun di skrip ekspor. Encoding dilakukan manual oleh tim data.

`STARTER`, `APPETIZER`, `MAIN_COURSE`, `RAMEN`, `RICE_BOWL`, `EXTRAS`, `CLASSIC`, `SIGNATURE`, `NON_COFFEE`, `REFRESHER`, `TEA_BASED`, `FLAVOURED_LATTE`

Menu tidak memiliki kategori bakery. Jika bakery masuk menu asli, cukup tambah item dengan kategori baru; kolom `category` berupa string, jadi tidak perlu migrasi schema.

### 4.3 Format ekspor CSV

Perintah (dari `apps/web`):

```bash
pnpm export:sales
pnpm export:sales -- --out exports/sales_real.csv --from 2026-06-01 --to 2026-11-30
```

Satu baris = satu item dalam satu transaksi. File default ditulis ke `apps/web/exports/sales_YYYYMMDD.csv` (tanggal UTC saat ekspor dijalankan). Folder `exports/` ada di `.gitignore`.

| Kolom          | Isi                                                                          |
| -------------- | ---------------------------------------------------------------------------- |
| `member_id`    | ID user; kosong untuk tamu tanpa akun                                        |
| `receipt`      | Nomor struk (`Sale.receiptNumber`); semua baris satu struk berbagi nilai ini |
| `timestamp`    | ISO 8601 UTC. WIB = UTC+7                                                    |
| `category_raw` | `MenuItem.category` apa adanya                                               |
| `item`         | Nama item saat transaksi (`SaleItem.itemName`)                               |
| `qty`          | Jumlah                                                                       |
| `price`        | Harga satuan saat transaksi (`SaleItem.unitPrice`), bukan subtotal           |

Skrip yang sama dipakai untuk data dummy sekarang dan data asli nanti. Format kolom identik, jadi pipeline preprocessing tidak perlu diubah.

Fitur perilaku (frekuensi, recency, rata-rata belanja, proporsi per kategori) tidak disimpan sebagai kolom. Semuanya dihitung dari CSV oleh tim data.

### 4.4 Karakteristik data dummy

| Aspek                | Nilai                                                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Member dummy         | 500 member massal (`member001@seed.kaktus.test` dan seterusnya, HP `0899xxxxxxx`) ditambah 12 member awal                                                          |
| Transaksi            | 3.084 sale, 6.532 baris item                                                                                                                                       |
| Rentang waktu        | 180 hari ke belakang dari hari seed dijalankan                                                                                                                     |
| Kunjungan per member | Sekitar 1 sampai 26; median sekitar 4; sekitar 4 member punya 20+ kunjungan; sekitar 90 member hanya sekali beli (angka dari uji generator, bisa bergeser sedikit) |
| Pola tersembunyi     | Beberapa kelompok perilaku laten dengan frekuensi dan nilai belanja berbeda, ditambah noise, supaya hasil cluster tidak terlalu rapi                               |
| Determinisme         | PRNG seed tetap: struktur data sama setiap seed dijalankan (tanggal bergeser relatif ke hari ini)                                                                  |
| Label kelompok laten | Tidak disimpan di database, supaya tidak menjadi kebocoran jawaban                                                                                                 |

**Data sengaja kotor untuk latihan preprocessing** (perkiraan dari desain generator):

| Gangguan                                                                                      | Perkiraan                                               |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Tamu tanpa akun (`memberId` null)                                                             | 463 dari 3.084 transaksi (sekitar 15%)                  |
| Nama tamu tidak konsisten (huruf besar/kecil, spasi ganda, "Kak X", hanya nama depan, kosong) | sebagian besar transaksi tamu                           |
| Nomor HP tamu tidak seragam (`08..`, `+62..`, `62..`, berstrip, string kosong, null)          | sebagian besar transaksi tamu                           |
| Outlier pesanan besar (traktiran/rombongan, 6 sampai 12 jenis item)                           | sekitar 2%                                              |
| Qty tidak wajar (10 sampai 20 pada satu item)                                                 | sekitar 1%                                              |
| Harga lama (unit price lebih rendah Rp 2.000 dari harga menu saat ini)                        | sekitar 8% baris pada transaksi lebih dari 90 hari lalu |
| Jam transaksi janggal (00:00 sampai 05:59)                                                    | sekitar 0,7%                                            |
| Penulisan `paymentMethod` tidak seragam (`QRIS`, `qris`, `Qris`, `QRIS ` dengan spasi)        | sekitar 6%                                              |
| Member berhenti datang (churn)                                                                | sekitar 22% member                                      |
| Member baru (mulai belanja belakangan)                                                        | sekitar 15% member                                      |
| Pilihan kategori acak lintas kategori                                                         | 12% item                                                |

Yang tidak dibuat kotor di database: label kategori (berasal dari menu, jadi selalu valid). Jika dibutuhkan, salah ketik kategori bisa disuntik di CSV hasil ekspor saja.

### 4.5 Peringatan penggunaan

- Pola pada data dummy adalah buatan generator. **Jangan melaporkan metrik model (silhouette, akurasi, dan sebagainya) dari data ini sebagai performa nyata.**
- Gunakan data dummy untuk membangun dan menguji pipeline. Latih ulang dan evaluasi dengan data transaksi asli.
- Struk `DEMO-EX-0001` adalah contoh tunggal dari spesifikasi dan ikut terekspor.

## 5. Tabel `VoucherRecommendation`

Menyimpan rekomendasi voucher dari model; admin menyetujui atau menolak.

| Kolom                                      | Keterangan                                        |
| ------------------------------------------ | ------------------------------------------------- |
| `userId`, `tierId`                         | Member yang direkomendasikan dan tier voucher-nya |
| `segmentLabel`                             | Label segmen dari model                           |
| `predictedBehavior`                        | Perilaku hasil prediksi dari model                |
| `confidence`                               | Float 0 sampai 1                                  |
| `modelName`                                | Nama/versi model                                  |
| `status`                                   | `PENDING` (default), `APPROVED`, `REJECTED`       |
| `reviewedById`, `reviewedAt`, `adminNotes` | Jejak keputusan admin                             |
| `redemptionId`                             | Unik, nullable; terisi saat `APPROVED`            |

**Kontrak untuk backend saat admin APPROVE** (jalankan dalam satu transaksi database):

1. Pastikan saldo poin member cukup untuk `tier.pointCost`.
2. Buat `VoucherRedemption` (status `ACTIVE`, kode unik, `expiresAt`).
3. Buat baris `PointLedger` negatif (`VOUCHER_REDEEMED`, isi `redemptionId`).
4. Update rekomendasi: `status = APPROVED`, `redemptionId`, `reviewedById`, `reviewedAt`.

Saat REJECT: update `status`, `reviewedById`, `reviewedAt`, dan opsional `adminNotes`. Tidak ada efek ke poin.

**Catatan**

- Bentuk tabel ini bergantung ke output model. Setelah model jadi, kolom boleh ditambah atau diganti lewat satu migrasi kecil tanpa mengganggu tabel lain.
- Data rekomendasi di seed hanya placeholder (24 baris: 17 `PENDING`, 4 `APPROVED`, 3 `REJECTED`). Label segmen (`demo_segment_a/b/c`) dan perilaku (`HIGH_VALUE_LOYAL`, `AT_RISK_CHURN`, `LIKELY_REPEAT`) diturunkan dari aturan sederhana berdasarkan frekuensi dan recency, bukan dari model asli. Seluruhnya diganti saat model jadi.
- Di seed, rekomendasi `APPROVED` hanya dibuat untuk member yang saldonya cukup.

## 6. Catatan untuk tim fullstack

### 6.1 Yang perlu dikerjakan di backend

- Beri poin saat `Sale` dibuat jika `memberId` terisi: `floor(total / points_multiplier_idr)`, `reason = SALE_COMPLETED`, isi `saleId`. Lakukan dalam transaksi yang sama dengan pembuatan `Sale`.
- Beri poin saat booking menjadi `COMPLETED`: `floor(total / points_multiplier_idr)`, `reason = BOOKING_COMPLETED`, isi `bookingId`. Booking F&B Inclusive dan Meeting+ bernilai total Rp 0, jadi tidak memberi poin; poin baru muncul dari `Sale` di kasir.
- Baca pembagi poin dari `SystemSetting` `points_multiplier_idr`, jangan menulis angka 1000 di kode. Seeder sudah mengikuti setting ini.
- Tangani error `P2002` pada `PointLedger` (unique constraint), jangan dianggap kegagalan sistem.
- Refund/void: tarik poin dengan baris `ADJUSTMENT` negatif. `Sale` belum punya status void, jadi belum ada kolomnya.
- Endpoint admin untuk `VoucherRecommendation`: daftar `PENDING`, approve, reject (kontrak di bagian 5).
- Validasi `paymentMethod` (nilai baku `CASH`, `QRIS`, `DEBIT`, `TRANSFER`). Kolomnya masih string bebas.
- Rapikan input `customerName` dan `customerPhone` di kasir (trim, format nomor). Data dummy sengaja menyertakan variasi yang kotor.
- Integrasi AI patroli: simpan hasil `/room-cleanliness/predict` ke `aiStatus`, `aiProbMessy`, `aiModelName`; isi `null` jika tidak ada foto atau layanan error.
- Pastikan penukaran voucher memeriksa saldo poin cukup sebelum membuat redemption. Data dummy lama pernah menghasilkan saldo negatif karena redemption demo tidak dicek (sudah diperbaiki di data, tapi aturan ini harus ada di backend).

### 6.2 Hal yang perlu diketahui

- Saldo poin selalu dihitung dari ledger. Jangan menambah kolom saldo di `User`.
- Diskon voucher di seed hanya berlaku untuk paket `VENUE_ONLY` (paket F&B Inclusive dan Meeting+ tidak punya biaya sewa untuk didiskon). Pastikan ini sesuai aturan aplikasi sebenarnya.
- Kolom waktu di `MonitoringReport` dan `WorkerShift` memakai `Timestamptz(3)`; tabel lain memakai tipe default Prisma.
- Setelah menarik perubahan ini, jalankan `pnpm exec prisma migrate dev` (lokal) atau `migrate deploy` (staging/produksi), lalu `pnpm prisma:generate`.
- **Baris saldo awal tidak ikut diperbarui oleh seeder.** Seeder melewati member yang sudah punya baris `MIGRATION_INITIAL_POINTS`. Database lokal yang di-seed sebelum perubahan skala poin masih menyimpan saldo awal skala lama (sepersepuluh), sehingga 4 member lama (`@example.com`) sempat bersaldo negatif setelah voucher demo ditukar. Perbaikan lokal: hapus baris `MIGRATION_INITIAL_POINTS` milik member `@example.com`, lalu jalankan seeder ulang. Database baru tidak terpengaruh.
- Migrasi ke database yang sudah berisi poin nyata butuh backfill terpisah: poin lama dihitung dengan laju Rp 10.000 = 1 poin. Migrasi ini tidak mengubah saldo lama. Jika ada data nyata, jangan jalankan seeder dan jangan asumsikan saldo lama otomatis dikali 10.
- Migrasi menambah unique constraint pada `PointLedger`. Jika database tujuan sudah punya duplikat `(bookingId, reason)`, migrasi akan gagal; bersihkan duplikat lebih dulu.

## 7. Asumsi dan keputusan yang belum final

| #   | Hal                                                                                                         | Asumsi di seed saat ini                                             | Siapa yang memutuskan       |
| --- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------- |
| 1   | Foto mana yang diklasifikasi AI (`photoUrl` atau `afterPhotoUrl`)                                           | `photoUrl`; satu set kolom `ai*`                                    | Tim AI                      |
| 2   | Perlu kolom `aiError` atau cukup `aiStatus = null` saat gagal                                               | Cukup `null`                                                        | Tim AI dan backend          |
| 3   | Hasil AI memengaruhi `isCompliant` dan `validationStatus`                                                   | Independen (laporan `DI_LUAR_JAM` tetap diklasifikasi)              | Tim AI dan backend          |
| 4   | Batas zona `prob_messy` (CLEAN, MERAGUKAN, MESSY)                                                           | Nilai seed 0,04 sampai 0,12 (CLEAN), 0,47 (MERAGUKAN), 0,83 (MESSY) | Tim AI                      |
| 5   | Lima kolom aspek patroli (`cleanlinessStatus` sampai `plantsStatus`) masih dipakai ringkasan LLM atau tidak | Tetap ada                                                           | Tim AI dan backend          |
| 6   | `WorkerShift` per tanggal kalender atau jadwal mingguan berulang                                            | Seed mengisi tanggal aktual sekaligus `dayOfWeek`                   | Backend                     |
| 7   | Harga tier voucher setelah laju poin berubah                                                                | Dikali 10 (imbal balik 1,25% sampai 2,9% dari belanja)              | Pemilik bisnis              |
| 8   | Refund/void: poin ditarik lewat `ADJUSTMENT`; perlu kolom `voidedAt` di `Sale`                              | Ditangani di backend, belum ada kolom                               | Backend                     |
| 9   | Tamu tanpa akun tidak mendapat poin                                                                         | Ya                                                                  | Pemilik bisnis              |
| 10  | Dasar poin booking: total setelah diskon voucher                                                            | Ya                                                                  | Pemilik bisnis              |
| 11  | Kategori bakery                                                                                             | Tidak ada di menu                                                   | Pemilik bisnis              |
| 12  | Struktur akhir `VoucherRecommendation`                                                                      | Placeholder                                                         | Tim data setelah model jadi |

## 8. Menjalankan secara lokal

Semua perintah dari `apps/web`.

```bash
pnpm install
pnpm exec prisma migrate dev          # terapkan migrasi
pnpm prisma:seed                      # isi data dummy (aman diulang)
pnpm export:sales                     # tulis CSV ke exports/sales_YYYYMMDD.csv
```

Script `export:sales` sudah ada di `apps/web/package.json`, dan `apps/web/exports/` sudah ada di `.gitignore`.

**Peringatan keamanan seeder**

- Seeder membuat akun admin, worker, dan member dengan password dari `.env` (atau nilai bawaan di kode). **Jangan dijalankan pada database produksi atau database bersama yang berisi data nyata.**
- Seeder menghapus dan membuat ulang data demo (booking `KKT-DEMO-*`, voucher `VCR-DEMO-*`, struk `DEMO-*`, laporan patroli berprefix `[DEMO]`). Seeder juga menghapus review milik user berdomain `@example.com`.
- Seeder berjalan beberapa detik sampai puluhan detik karena ribuan baris transaksi.
- Idempotensi: menjalankan seeder dua kali menghasilkan struktur data yang sama. Tanggal bergeser relatif terhadap hari seeder dijalankan, sementara member massal dan ID demo tidak berganda. Pengecualian: baris saldo awal `MIGRATION_INITIAL_POINTS` tidak ditimpa (lihat 6.2).
