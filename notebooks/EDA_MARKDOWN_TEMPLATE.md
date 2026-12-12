# Template Struktur Markdown Notebook EDA (01–04)

Dokumen ini menjadi panduan standar penyusunan dan penyeragaman sel markdown pada seluruh notebook Data Science di folder `notebooks/` (`01` s.d. `04`).

---

## Aturan Pengaman Sebelum Revisi Markdown

1. **Jangan mengubah sel kode** atau menghapus sel kode/output yang sudah ada (cukup revisi/sisipkan sel markdown).
2. **Cocokkan setiap angka di markdown dengan output sel kode** di atasnya — jangan membulatkan atau mengubah angka tanpa verifikasi output.
3. **Wajib mempertahankan catatan standar:**
   - Status **data dummy** (kecuali katalog master `Room`, `Package`, `MenuItem`) sehingga hasil tidak dibaca sebagai kinerja aktual Kaktus Coffee Place.
   - Aturan **privasi / tanpa PII** (tanpa nama, nomor HP, email, atau ID pribadi).
   - Konversi zona waktu **UTC → `Asia/Jakarta` (WIB, UTC+7)** bila memakai kolom timestamp.

---

## Kerangka Standar Markdown

### Cell 0 — Judul, Tujuan, Pertanyaan, & Catatan Wajib

```markdown
# 0X - [Judul Topik Analisis] Kaktus Coffee Place

**Tujuan:** [1–2 kalimat tujuan utama notebook & peran hasilnya (dashboard / fitur model / aturan sistem).]

**Ruang Lingkup & Batasan:** [Opsional: mis. non-penilaian individu, level transaksi, filter `[Seed]` saja.]

**Pertanyaan Analisis (sesuai `notebooks/README.md`):**

- **Pertanyaan X (PX):** [Rumusan pertanyaan] _(Tujuan: ...)_
- **Pertanyaan Y (PY):** [Rumusan pertanyaan] _(Tujuan: ...)_

**Sumber Data:** tabel `"..."`, `"..."` melalui koneksi PostgreSQL baca-saja (`ANALYTICS_DATABASE_URL` / `analytics_ro`).

> **Catatan Data Dummy, Privasi, & Zona Waktu:**
>
> - [Jelaskan tabel mana yang data master Kaktus dan mana yang **data dummy**; tegaskan temuan dummy bukan kinerja/bisnis aktual Kaktus.]
> - [Jelaskan kolom pribadi/PII yang dikecualikan atau dianonimkan.]
> - [Jika ada timestamp: seluruh waktu UTC dikonversi ke **`Asia/Jakarta` (WIB, UTC+7)**.]
```

---

### _(Opsional)_ Catatan Pembaruan Data

_(Tambahkan di bawah Cell 0 hanya jika notebook pernah diperbarui karena perubahan seeder/skema/ruang lingkup.)_

```markdown
## Catatan Pembaruan Data ([Tanggal])

1. **Perubahan Tujuan / Ruang Lingkup:** [...]
2. **Perubahan Seeder & Data:** [...]
3. **Komposisi Data Dipakai vs Dikecualikan:** _(tabel jumlah baris & rentang WIB per tabel)_
4. **Perbandingan Angka Lama vs Baru:** _(tabel metrik, lama, baru, selisih, status)_
5. **Kasus yang Tidak Dibangkitkan Seeder:** _(jelaskan jujur nilai 0 atau proksi yang dipakai)_
```

---

### Bagian 1 — Library dan Konfigurasi

```markdown
## 1. Library dan Konfigurasi
```

_(diikuti sel kode import, palet, konstanta, dan helper)_

---

### Bagian 2 — Data Wrangling

```markdown
## 2. Data Wrangling

### 2.1 Gathering (Pengambilan Data Baca-Saja)
```

_(diikuti sel kode koneksi DB & kueri `SELECT`)_

```markdown
### 2.2 Assessing (Verifikasi Skema, Zona Waktu, & Kualitas Data)
```

_(diikuti sel kode audit skema, missing values, anomali, duplikat, zona waktu)_

```markdown
### 2.3 Cleaning (Pembersihan & Flagging)
```

_(lewati sub-bab 2.3 bila tidak ada cleaning; gabungkan ke 2.2)_

```markdown
**Ringkasan Assessing & Cleaning:**

- **Integritas skema & zona waktu:** [...]
- **Temuan kualitas data:** [...]
- **Dampak cleaning:** [jumlah baris sebelum → sesudah, beserta alasannya.]
```

---

### Bagian 3 s.d. N — Pembahasan per Pertanyaan (P1, P2, ...)

Ulangi pola 4 blok ini untuk setiap pertanyaan analisis:

```markdown
## [Nomor]. Pertanyaan [PX]: [Judul Pertanyaan]

[1–2 kalimat konteks, definisi metrik, atau asumsi yang dipakai untuk menjawab pertanyaan ini.]
```

_(diikuti sel kode agregasi/tabel dan sel kode visualisasi)_

```markdown
**Interpretasi Pertanyaan [PX]:**

- **[Temuan 1]:** [Angka eksak dari output + artinya (_so what?_).]
- **[Temuan 2]:** [Angka eksak + catatan batasan/artefak data dummy jika relevan.]
```

---

### _(Opsional)_ Rujukan Implementasi (Dashboard / Model)

```markdown
## [N]. Rujukan Implementasi ([Dashboard Admin / Seleksi Fitur Model])

- **Untuk EDA 01–03 (dashboard/aturan):** definisi tertulis metrik & kategori, ambang rekomendasi + alternatifnya, kueri SQL `SELECT` rujukan (WIB), dan catatan batasan data.
- **Untuk EDA 04 (persiapan model):** pembentukan fitur kandidat & keputusan seleksi fitur.
```

---

### Kesimpulan dan Rekomendasi

```markdown
## [N+1]. Kesimpulan dan Rekomendasi

> **Pengingat Data Dummy:** [1 kalimat pengingat ruang lingkup data.]

1. **[Topik Temuan 1]:** Temuan utama → Implikasi bagi sistem/dashboard → Rekomendasi.
2. **[Topik Temuan 2]:** Temuan utama → Implikasi bagi sistem/dashboard → Rekomendasi.

### Hal yang Perlu Dikonfirmasi (Opsional)

1. [Daftar asumsi bisnis/operasional yang masih perlu dikonfirmasi ke Kaktus atau tim Web/AE.]
```

---

### _(Opsional)_ Ekspor Tabel Hasil & Kamus Kolom

_(Hanya untuk notebook yang menulis file ke `notebooks/outputs/`.)_

```markdown
## [N+2]. Ekspor Tabel Hasil (`notebooks/outputs/<nama_file>.csv`)

[Penjelasan singkat isi file, jumlah baris/kolom, dan jaminan tanpa PII/path lokal.]
```

_(diikuti sel kode ekspor & verifikasi baca ulang)_

```markdown
### Kamus Kolom `<nama_file>.csv` _(Seluruh Data Merupakan Data Dummy)_

| Kolom | Tipe                                | Arti & Rumus |
| ----- | ----------------------------------- | ------------ |
| `...` | `string` / `int` / `float` / `bool` | ...          |
```

---

## Checklist Penyeragaman Besok (EDA 01–04)

- [ ] **EDA 01** (`01_eda_rooms_packages.ipynb`): samakan penomoran heading (`## 1. Library dan Konfigurasi`, `## 2. Data Wrangling` → `2.1 Gathering`, `2.2 Assessing`), rapikan kotak `> Catatan Data Dummy` di Cell 0, dan rapikan format `**Interpretasi Pertanyaan 1/2:**`.
- [ ] **EDA 02** (`02_eda_booking_patterns.ipynb`): samakan `## 1. Library dan Konfigurasi`, `## 2. Data Wrangling` (`2.1 Gathering`, `2.2 Assessing`), tambahkan/rapikan `**Interpretasi Pertanyaan 3/4/5:**` setelah tiap grafik, serta selaraskan penutup `## Kesimpulan dan Rekomendasi`.
- [ ] **EDA 03** (`03_eda_room_monitoring.ipynb`): sudah mengikuti template; cek kembali keseragaman gaya heading minor.
- [ ] **EDA 04** (`04_data_understanding_transaction_patterns.ipynb`): sudah mengikuti template; samakan gaya `### Interpretasi...` di Cell 36 dengan pola `**Interpretasi Pertanyaan 17:**` bila ingin 100% seragam.
