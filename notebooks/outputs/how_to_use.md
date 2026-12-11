# Panduan Penggunaan `transaction_features.csv`

---

## Asal Data

- **Sumber database:** tabel `"Sale"`, `"SaleItem"`, dan `"MenuItem"` di PostgreSQL lokal, diambil secara baca-saja (`SELECT` eksplisit, tanpa `SELECT *`).
- **Rentang tanggal data:** `2026-06-09` s.d. `2026-12-05` WIB (**180 hari kalender**, **180 hari aktif**). Kolom tanggal tidak disimpan di CSV; informasi rentang tanggal ini diambil dari hasil Pertanyaan 12 pada notebook `04_data_understanding_transaction_patterns.ipynb`.
- **Tanggal pembuatan CSV:** `2026-12-06` (berdasarkan tanggal modifikasi file `transaction_features.csv`).
- **Status data:** **SELURUH DATA TRANSAKSI ADALAH DATA DUMMY DARI SEED** (hanya katalog `MenuItem` yang berasal dari daftar menu Kaktus Coffee Place). Pola yang muncul di dalam file ini mencerminkan cara skrip seed membangkitkan data, **bukan** perilaku pelanggan aktual Kaktus Coffee Place.

---

## Struktur File

- **Dimensi:** **3.084 baris × 28 kolom** (`0` nilai kosong / `NULL` pada seluruh kolom).
- **Unit observasi:** satu baris mewakili **satu struk transaksi (`Sale`)**, tanpa identitas pembeli.
- **Cakupan cleaning:**
  - `in_df_clean == True`: **3.019 baris (97,89%)** — himpunan bersih utama yang dipakai di analisis notebook 04.
  - `in_df_clean == False`: **65 baris (2,11%)** — transaksi jam `00:00–05:59` WIB atau memiliki `SaleItem.quantity >= 10`.
  - `in_df_clean & ~is_large_receipt`: **2.958 baris (95,91%)** — transaksi bersih reguler tanpa 61 struk besar (`>= 6` baris item).

---

## Kamus Kolom

Seluruh **28 kolom** pada `transaction_features.csv` (contoh nilai diambil dari baris pertama CSV):

| Kolom                     | Tipe (`pandas`) | Arti                                                                                                                                                                        | Contoh Nilai      |
| ------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `sale_id`                 | `str`           | ID unik transaksi (`Sale.id`); hanya kunci baris, **bukan fitur model**.                                                                                                    | `demo-sale-00001` |
| `n_kopi`                  | `int64`         | Total kuantitas item kelompok **kopi** dalam transaksi.                                                                                                                     | `0`               |
| `n_non_kopi`              | `int64`         | Total kuantitas item kelompok **non-kopi** dalam transaksi.                                                                                                                 | `1`               |
| `n_makanan_berat`         | `int64`         | Total kuantitas item kelompok **makanan berat** dalam transaksi.                                                                                                            | `3`               |
| `n_snack`                 | `int64`         | Total kuantitas item kelompok **snack** dalam transaksi.                                                                                                                    | `0`               |
| `n_tambahan`              | `int64`         | Total kuantitas item kelompok **tambahan** dalam transaksi.                                                                                                                 | `0`               |
| `has_kopi`                | `int64`         | Indikator biner (`0`/`1`) apakah struk memuat minimal 1 item **kopi**.                                                                                                      | `0`               |
| `has_non_kopi`            | `int64`         | Indikator biner (`0`/`1`) apakah struk memuat minimal 1 item **non-kopi**.                                                                                                  | `1`               |
| `has_makanan_berat`       | `int64`         | Indikator biner (`0`/`1`) apakah struk memuat minimal 1 item **makanan berat**.                                                                                             | `1`               |
| `has_snack`               | `int64`         | Indikator biner (`0`/`1`) apakah struk memuat minimal 1 item **snack**.                                                                                                     | `0`               |
| `has_tambahan`            | `int64`         | Indikator biner (`0`/`1`) apakah struk memuat minimal 1 item **tambahan**.                                                                                                  | `0`               |
| `jumlah_item`             | `int64`         | Total seluruh kuantitas item dalam satu struk (`SUM(SaleItem.quantity)`).                                                                                                   | `4`               |
| `jumlah_kelompok_berbeda` | `int64`         | Banyaknya kelompok menu berbeda dalam satu struk (`1–5`, hasil `SUM(has_*)`).                                                                                               | `2`               |
| `total`                   | `int64`         | Nilai total transaksi dalam Rupiah (`Sale.total`).                                                                                                                          | `155000`          |
| `rata2_harga_item`        | `float64`       | Rata-rata harga per unit item (Rp), dihitung langsung dari `SaleItem.unitPrice` tertimbang kuantitas (`SUM(unitPrice * quantity) / SUM(quantity)`), bukan `MenuItem.price`. | `38750.0`         |
| `jam`                     | `int64`         | Jam transaksi (`0–23`) dalam zona waktu `Asia/Jakarta` (WIB).                                                                                                               | `10`              |
| `hari`                    | `str`           | Nama hari transaksi dalam Bahasa Indonesia (`Senin`–`Minggu`, WIB).                                                                                                         | `Selasa`          |
| `hari_num`                | `int64`         | Kode numerik hari (`0` = Senin s.d. `6` = Minggu, WIB).                                                                                                                     | `1`               |
| `tipe_hari`               | `str`           | Kategori hari: `Hari Kerja` (Senin–Jumat) atau `Akhir Pekan` (Sabtu–Minggu).                                                                                                | `Hari Kerja`      |
| `is_akhir_pekan`          | `int64`         | Indikator biner akhir pekan (`1` jika Sabtu/Minggu, `0` jika Senin–Jumat).                                                                                                  | `0`               |
| `metode_bayar`            | `str`           | Metode pembayaran bersih hasil `.strip().upper()` (`QRIS`, `CASH`, `DEBIT`, `TRANSFER`).                                                                                    | `DEBIT`           |
| `is_member`               | `int64`         | Indikator biner transaksi member (`1` jika `memberId IS NOT NULL` di SQL, `0` jika tamu); tanpa nilai `memberId`.                                                           | `1`               |
| `is_pm_dirty`             | `bool`          | Flag apakah `paymentMethod` asli memiliki variasi kapitalisasi/spasi sebelum dinormalisasi.                                                                                 | `False`           |
| `is_off_hours`            | `bool`          | Flag apakah transaksi terjadi pada jam `00:00–05:59` WIB (di luar jam operasional kafe).                                                                                    | `False`           |
| `is_outlier_qty`          | `bool`          | Flag apakah struk memuat minimal 1 baris `SaleItem` dengan `quantity >= 10`.                                                                                                | `False`           |
| `is_large_receipt`        | `bool`          | Flag apakah struk memuat `>= 6` baris `SaleItem` (`6–12` baris; kandidat transaksi rombongan/meeting).                                                                      | `False`           |
| `has_historical_price`    | `bool`          | Flag apakah struk memuat minimal 1 item dengan `SaleItem.unitPrice != MenuItem.price` (snapshot harga historis `-Rp 2.000`).                                                | `False`           |
| `in_df_clean`             | `bool`          | Penanda apakah baris termasuk himpunan bersih analisis utama (`~is_off_hours & ~is_outlier_qty`).                                                                           | `True`            |

### Mapping 12 Kategori `MenuItem` ke 5 Kelompok Menu

Mapping berikut disepakati bersama tim AE dan terpetakan 100% dari seluruh 12 kategori di `MenuItem`:

| Kelompok Menu   | Kategori `MenuItem`                       |
| --------------- | ----------------------------------------- |
| `kopi`          | `CLASSIC`, `SIGNATURE`, `FLAVOURED_LATTE` |
| `non_kopi`      | `NON_COFFEE`, `REFRESHER`, `TEA_BASED`    |
| `makanan_berat` | `MAIN_COURSE`, `RAMEN`, `RICE_BOWL`       |
| `snack`         | `STARTER`, `APPETIZER`                    |
| `tambahan`      | `EXTRAS`                                  |

---

## Kolom Flag Hasil Cleaning

File CSV menyimpan seluruh **3.084 baris** beserta kolom flag agar tim AE bebas menentukan kebijakan penyaringan: gunakan `in_df_clean == True` untuk langsung memakai dataset bersih notebook 04, atau muat seluruh baris dan tangani masing-masing flag sesuai kebutuhan eksperimen.

| Flag                   | Jumlah Baris (`True`) | Persentase (dari 3.084) | Arti                                                                                                                                               | Perlakuan pada `in_df_clean`                                                      |
| ---------------------- | --------------------: | ----------------------: | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `is_pm_dirty`          |                   181 |                   5,87% | `paymentMethod` asli tidak konsisten (huruf kecil/campuran/spasi).                                                                                 | Dipertahankan (nilai di kolom `metode_bayar` sudah dinormalisasi).                |
| `is_off_hours`         |                    23 |                   0,75% | Transaksi terjadi pada jam `00:00–05:59` WIB (di luar operasional `08–22` WIB).                                                                    | **Dikeluarkan** (`in_df_clean = False`).                                          |
| `is_outlier_qty`       |                    42 |                   1,36% | Struk memiliki minimal 1 baris item dengan `quantity >= 10` (rentang 10–20).                                                                       | **Dikeluarkan** (`in_df_clean = False`).                                          |
| `is_large_receipt`     |                    68 |                   2,20% | Struk memiliki `6–12` baris `SaleItem` (**61 baris / 2,02%** tersisa di `in_df_clean`, 7 lainnya beririsan dengan `is_outlier_qty`).               | **Dipertahankan** dengan flag (`in_df_clean = True` bila tidak `is_outlier_qty`). |
| `has_historical_price` |                   268 |                   8,69% | Struk memuat item dengan `unitPrice` lebih rendah `Rp 2.000` dari `MenuItem.price` saat ini (snapshot harga historis yang sah).                    | **Dipertahankan** dengan flag.                                                    |
| `in_df_clean`          |                 3.019 |                  97,89% | Himpunan bersih utama (`~is_off_hours & ~is_outlier_qty`; 65 baris / 2,11% bernilai `False`, 0 irisan antara `is_off_hours` dan `is_outlier_qty`). | Penanda filter utama.                                                             |

---

## Rekomendasi Fitur (dari Notebook 04 — Pertanyaan 17 & Kesimpulan)

Keputusan seleksi fitur berikut disusun **tanpa label** berdasarkan variansi, _sparsity_, korelasi `|r| > 0,8`, _skewness_, dan PCA eksploratif pada dua skenario: **Skenario A** (`in_df_clean == True`, `n = 3.019`) dan **Skenario B** (`in_df_clean & ~is_large_receipt`, `n = 2.958`).

- **Fitur inti disarankan:** `n_kopi`, `n_non_kopi`, `n_makanan_berat`, `n_snack`, `total`, `jumlah_kelompok_berbeda`, `rata2_harga_item`.
  - _Alternatif representasi dari notebook:_ ubah `n_<kelompok>` menjadi proporsi `n_<kelompok> / jumlah_item` + `log1p(total)` + `log1p(jumlah_item)` jika ingin memisahkan pola komposisi dari ukuran keranjang.
- **Fitur opsional (uji A/B):** `jam`, `is_akhir_pekan`. Sinyal hubungannya dengan kombinasi menu sangat lemah di data ini; bila `jam` dimasukkan, pertimbangkan encoding siklis (`sin`/`cos` 24 jam).
- **Fitur yang dibuang dari input jarak _clustering_:**
  - `has_*` (jika `n_*` sudah dipakai) dan `jumlah_item` (jika `n_*` & `total` sudah dipakai).
  - `n_tambahan` & `has_tambahan` (sangat sparse: `90,73%` nol di Skenario A / `91,11%` di Skenario B; kontribusi pendapatan hanya `1,20%`).
  - `metode_bayar` (`pay_DEBIT` `82,21%` nol, `pay_TRANSFER` `93,31%` nol, asosiasi sangat lemah) — gunakan hanya untuk _profiling_ pasca-_clustering_.
  - `hari`, `hari_num`, `tipe_hari` (duplikat teks / diringkas oleh `is_akhir_pekan`).
  - `is_member` (imbalanced `84,86%` = 1; dipakai untuk _profiling_ atau filter penargetan voucher, bukan jarak _clustering_).
  - `sale_id` dan seluruh kolom flag cleaning (`is_pm_dirty`, `is_off_hours`, `is_outlier_qty`, `is_large_receipt`, `has_historical_price`, `in_df_clean`).
- **Catatan redundansi (jangan dipakai bersamaan):**
  - **Pasangan `n_*` dan `has_*`:** di Skenario A korelasinya tampak moderat (`r = 0,44–0,80`) karena tertutup 61 struk besar, tetapi di Skenario B (transaksi reguler) **kelima pasangan melonjak melewati `|r| > 0,8`** (`0,82–0,91`). Pilih salah satu representasi saja agar kelompok menu tidak mendapat bobot ganda di metrik jarak.
  - **`jumlah_item` dan `total`:** berkorelasi sangat tinggi di kedua skenario (`r = 0,99` di A; `r = 0,92` di B), dan `jumlah_item` secara matematis sama dengan `SUM(n_*)`.
  - **Peringatan redundansi struktural `jumlah_kelompok_berbeda`:** meskipun korelasi linearnya terhadap fitur lain tidak melebihi `0,8`, kolom `jumlah_kelompok_berbeda` **diturunkan langsung dari kolom `n_*`** (secara eksak `SUM(n_* > 0)` / `SUM(has_*)`). Perhatikan potensi bobot ganda terhadap dimensi keragaman keranjang saat menyusun bobot atau evaluasi klaster.
- **Scaling dan transformasi:**
  - Terapkan **`np.log1p`** pada fitur hitung/nominal yang _right-skewed_ (`n_kopi`, `n_non_kopi`, `n_makanan_berat`, `n_snack`, `total`), serta `jumlah_kelompok_berbeda` bila struk besar ikut (`skew = 1,02` di A vs `0,83` / normal di B).
  - `rata2_harga_item` (`skew = -0,27`) cukup langsung di-scale tanpa `log1p`.
  - Gunakan **`RobustScaler`** jika 61 struk besar disertakan (Skenario A), atau **`StandardScaler`** jika struk besar dipisahkan (Skenario B).
- **Perlakuan struk besar (`is_large_receipt`, 61 baris di `in_df_clean`):** disarankan **dipisahkan** sebagai segmen khusus (_Group/Meeting Order_) sebelum _clustering_ transaksi reguler, karena menyertakannya membuat simpangan baku `total` melonjak >3x (`Rp 40.765` → `Rp 132.224`) dan membuat PC1 didominasi volume belanja semata.

---

## Peringatan

1. **Data sepenuhnya dummy:** jangan menyimpulkan perilaku pelanggan aktual Kaktus Coffee Place dari pola yang ditemukan pada CSV ini. Seluruh pola transaksi adalah hasil generator seed dan hanya valid untuk menguji pipeline _clustering_, klasifikasi, dan integrasi rekomendasi voucher.
2. **Tidak ada label dan hindari validasi melingkar:** dataset ini belum memiliki label kelas. Segmen baru terbentuk setelah tim AE menjalankan _clustering_. Jangan menggunakan fitur yang dipakai membentuk klaster untuk "membuktikan" bahwa klaster tersebut penting atau terpisah secara prediktif (validasi melingkar).
3. **Hubungan konteks waktu dan metode bayar dengan kombinasi menu sangat lemah:** pada data ini, seluruh nilai **Cramér's V** terhadap Top 5 kombinasi menu berada di bawah `0,10` — `segmen_jam` = **`0,04`** (`p = 0,45`), `tipe_hari` = **`0,06`** (`p = 0,03`), `hari` = **`0,06`** (`p = 0,00`), dan `metode_bayar` = **`0,05`** (`p = 0,03`), serta per kelompok menu hanya `0,00–0,08`. Lemahnya hubungan ini kemungkinan besar berasal dari cara seed membangkitkan data.
4. **Ketidaksesuaian `DEBIT` dengan validasi aplikasi:** data seed mengandung **`545` transaksi `DEBIT` (`17,67%` total; `537` / `17,79%` di `in_df_clean`)**, sedangkan validasi aplikasi hanya mengizinkan `CASH`, `QRIS`, dan `TRANSFER`. Jangan mem-hardcode 3 metode bayar saja saat membaca CSV, namun sesuaikan dengan skema aplikasi saat integrasi produksi.
5. **Angka dapat berubah bila seed dijalankan ulang:** rentang tanggal data demo dibangkitkan relatif terhadap hari seed dieksekusi, sehingga jumlah baris, rentang tanggal, dan distribusi angka bisa berubah setelah _re-seed_.

---

## Cara Memakai

Contoh kode berikut dijalankan dari direktori root repositori menggunakan path relatif:

```python
import numpy as np
import pandas as pd
from sklearn.preprocessing import RobustScaler

# 1. Muat CSV (3.084 baris x 28 kolom)
df = pd.read_csv("notebooks/outputs/transaction_features.csv")

# 2. Filter data bersih utama (3.019 baris x 28 kolom)
df_clean = df[df["in_df_clean"]].copy()

# Opsional: pisahkan 61 struk besar untuk clustering transaksi reguler (2.958 baris x 28 kolom)
# df_clean = df_clean[~df_clean["is_large_receipt"]].copy()

# 3. Pilih fitur inti rekomendasi dari notebook 04
fitur_inti = [
    "n_kopi",
    "n_non_kopi",
    "n_makanan_berat",
    "n_snack",
    "total",
    "jumlah_kelompok_berbeda",
    "rata2_harga_item",
]
X = df_clean[fitur_inti].copy()

# 4. Transformasi log1p pada fitur skewed (termasuk total) lalu RobustScaler
kolom_log1p = [
    "n_kopi",
    "n_non_kopi",
    "n_makanan_berat",
    "n_snack",
    "total",
    "jumlah_kelompok_berbeda",
]
X[kolom_log1p] = np.log1p(X[kolom_log1p])

scaler = RobustScaler()
X_scaled = pd.DataFrame(
    scaler.fit_transform(X),
    columns=fitur_inti,
    index=X.index,
)
print(X_scaled.shape)  # (3019, 7)
```

Hasil verifikasi eksekusi terhadap `notebooks/outputs/transaction_features.csv`: `df.shape == (3084, 28)`, `df_clean.shape == (3019, 28)`, `df_clean[~df_clean["is_large_receipt"]].shape == (2958, 28)`, dan `X_scaled.shape == (3019, 7)` dengan `0` nilai `NaN`.

---

## Privasi

Dataset ini tidak memuat identitas pembeli maupun kasir (tidak ada nama, nomor telepon, ID member, maupun ID kasir). Kolom-kolom berikut **sengaja tidak diambil** sejak kueri SQL atau tidak diekspor ke CSV:

- `customerName`
- `customerPhone`
- `memberId` (digantikan kolom boolean turunan `is_member` yang dihitung di SQL tanpa mengambil nilai ID)
- `createdById`
- `imageUrl`
- `receiptNumber` (digunakan hanya untuk audit di notebook, tidak diekspor ke CSV)

---

## Cara Membuat Ulang

1. Pastikan database PostgreSQL lokal sudah berjalan dan terisi data seed.
2. Pastikan file `.env` berisi `ANALYTICS_DATABASE_URL` (atau `DATABASE_URL` sebagai fallback).
3. Jalankan ulang seluruh sel `notebooks/04_data_understanding_transaction_patterns.ipynb` dari atas sampai bawah menggunakan kernel bersih (misalnya `python -m nbconvert --to notebook --execute --inplace notebooks/04_data_understanding_transaction_patterns.ipynb`).
4. Sel terakhir pada notebook akan menimpa `notebooks/outputs/transaction_features.csv` secara otomatis.

---
