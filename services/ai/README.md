# AI Services (FastAPI) - Kaktus Coffee

Layanan AI microservice untuk:

1. Rekomendasi menu kopi & pairing ruangan cerdas (Collaborative Filtering / LLM).
2. Estimasi okupansi dan peramalan load ruangan.
3. Otomasi evaluasi kepatuhan monitoring ruangan (Computer Vision / Multimodal AI).
4. Rekomendasi voucher transaksi berdasarkan klasifikasi perilaku pembelian (Machine Learning / Random Forest).

## Setup Lokal

```bash
# Buat virtual environment
python -m venv .venv

# Aktifkan virtual environment
# Windows (PowerShell):
.venv\Scripts\Activate.ps1
# Windows (CMD):
.venv\Scripts\activate.bat
# Linux/macOS:
source .venv/bin/activate

# Install dependensi
pip install -r requirements.txt

# Jalankan service dalam mode dev
uvicorn main:app --reload --port 8000
```

Setelah server berjalan, dokumentasi interaktif Swagger UI tersedia di `[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)`.

---

## Fitur: Room Cleanliness Classifier

Modul Computer Vision (`room_cleanliness/`) untuk mengklasifikasikan kerapian ruangan (`CLEAN`, `MERAGUKAN`, atau `MESSY`) dari foto patroli menggunakan model **EfficientNetV2B0** berformat ONNX (`onnxruntime` di CPU, tanpa dependensi TensorFlow).

### Artefak Model

Disimpan di `services/ai/models/`:

- `efficientnetv2b0.onnx` — model terlatih siap produksi (CPU inference).
- `model_metadata.json` — kontrak input/output, ukuran gambar, _threshold_, dan metrik evaluasi.

### Daftar Endpoint

| Method | Endpoint                    | Deskripsi                                                                |
| ------ | --------------------------- | ------------------------------------------------------------------------ |
| `GET`  | `/health`                   | Cek status kesehatan microservice.                                       |
| `GET`  | `/room-cleanliness/info`    | Menampilkan metadata model aktif, _threshold_, dan metrik uji.           |
| `POST` | `/room-cleanliness/predict` | Memprediksi kebersihan ruangan dari file gambar (`multipart/form-data`). |

### Contoh Request (`POST /room-cleanliness/predict`)

Format file yang didukung: `JPG`, `JPEG`, `PNG`, `WEBP` (maksimal **10 MB**).

```bash
curl -X POST "http://127.0.0.1:8000/room-cleanliness/predict" \
  -H "accept: application/json" \
  -F "file=@contoh_ruangan.jpg"
```

### Contoh Response (`200 OK`)

```json
{
  "filename": "contoh_ruangan.jpg",
  "status": "CLEAN",
  "prob_messy": 0.1127,
  "prob_clean": 0.8873,
  "latency_ms": 62.68,
  "model_name": "kaktus_efficientnetv2b0"
}
```

### Aturan 3 Zona Status

| Status      | Rentang `prob_messy` | Rekomendasi Tindak Lanjut                                |
| ----------- | -------------------- | -------------------------------------------------------- |
| `CLEAN`     | `< 0.35`             | Ruangan terdeteksi rapi.                                 |
| `MERAGUKAN` | `0.35 – 0.6499`      | Zona ragu; disarankan verifikasi manual oleh admin/staf. |
| `MESSY`     | `>= 0.65`            | Ruangan terdeteksi berantakan; perlu pembersihan.        |

### Evaluasi, Penanganan Imbalance, dan Perbandingan Model

- **Dataset dan pembagian data:** Gabungan 10 arsip publik (9 arsip Roboflow Universe berlisensi CC BY 4.0 dan 1 arsip Kaggle _Messy vs Clean Room_), menghasilkan 2.751 foto dalam 2.278 grup kemiripan embedding CLIP (`cosine >= 0.90`). Pembagian data dilakukan per grup sebesar 80/10/10 (train: 1.784 clean / 417 messy; val: 223 / 52; test: 223 / 52) agar foto kembar tidak bocor ke data uji. Rincian sumber dan lisensi ada di `ml/room_classifier/DATA_CARD.md`.
- **Penanganan class imbalance:** Rasio kelas timpang (2.231 clean vs 522 messy) ditangani dengan penerapan `class_weight` saat pelatihan serta pemantauan metrik PR-AUC dan F1-Score, bukan akurasi semata.
- **Peningkatan kinerja (Two-Stage Fine-Tuning):** Pelatihan dua tahap pada EfficientNetV2B0 menaikkan PR-AUC validasi dari `0.9851` (Stage 1) menjadi `0.9897` (Stage 2), menurunkan LogLoss validasi dari `0.0529` menjadi `0.0465`, dan menaikkan Best F1 validasi dari `0.9720` menjadi `0.9808`.

Perbandingan dua model pada test set yang sama (275 foto: 223 clean, 52 messy; notebook: `ml/room_classifier/notebooks/Image_Classification_Kaktus.ipynb`):

| Model                          | Params (M) | ONNX Size (MB) | Test PR-AUC | Test ROC-AUC | Test LogLoss | F1 @ 0.50  | FP / FN @ 0.50 | CPU Mean (ms) |
| :----------------------------- | :--------: | :------------: | :---------: | :----------: | :----------: | :--------: | :------------: | :-----------: |
| MobileNetV2                    |    2.26    |      8.51      |   0.9961    |    0.9991    |    0.0574    |   0.9293   |     1 / 6      |     25.21     |
| **EfficientNetV2B0 (Dipilih)** |  **5.92**  |   **22.41**    | **0.9932**  |  **0.9985**  |  **0.0432**  | **0.9811** |   **2 / 0**    |   **22.04**   |

- **Alasan pemilihan model:** EfficientNetV2B0 dipilih sebagai model produksi karena menghasilkan 0 False Negative pada test set (tidak ada ruangan berantakan yang lolos sebagai rapi), F1@0.50 lebih tinggi (`0.9811` vs `0.9293`), LogLoss lebih rendah (`0.0432` vs `0.0574`), dan latensi inferensi CPU rata-rata lebih cepat (`22.04 ms`, P95 `24.37 ms`).
- **Keterbatasan:** Dataset berasal dari foto ruang publik, bukan foto asli ruang meeting Kaktus Coffee Place, sehingga validasi ulang menggunakan foto lapangan tetap diperlukan untuk memantau domain shift.

### Environment Variables (Opsional)

- `ORT_THREADS`: jumlah _thread_ CPU untuk ONNX Runtime (default: `2`).

---

## Fitur: Monthly Monitoring Summary (LLM / Gemini)

Modul LLM (`monitoring_summary/`) untuk menyusun ringkasan evaluasi bulanan monitoring patroli worker menggunakan **Google Gemini API** (`google-genai`). Seluruh angka metrik dihitung secara deterministik terlebih dahulu dari PostgreSQL menggunakan akun baca-saja (`analytics_ro`) agar narasi bebas halusinasi.

### Konfigurasi Environment (`.env`)

Salin `.env.example` menjadi `.env` di dalam `services/ai/`, lalu isi variabel berikut:

- `ANALYTICS_DATABASE_URL`: connection string PostgreSQL read-only (`analytics_ro`) ke `kaktus_coffee_db` (tanpa `?schema=public`).
- `GEMINI_API_KEY`: API key dari Google AI Studio.
- `GEMINI_MODEL`: model utama Gemini (default: `gemini-2.5-flash`).
- `GEMINI_FALLBACK_MODEL`: model cadangan Gemini jika model utama mengalami gangguan/503 (default: `gemini-2.5-flash`).
- `GEMINI_TIMEOUT_SECONDS`: batas waktu panggilan API Gemini dalam detik (default: `20`).
- `APP_TIMEZONE`: zona waktu operasional untuk batas bulan kalender (default: `Asia/Jakarta`).
- `CORS_ALLOW_ORIGINS`: origin frontend yang diizinkan, dipisahkan koma (default: `http://localhost:3000`).

### Endpoint

| Method | Endpoint                      | Deskripsi                                                                       |
| ------ | ----------------------------- | ------------------------------------------------------------------------------- |
| `POST` | `/monitoring-summary/monthly` | Menghitung metrik patroli 1 bulan kalender (WIB) dan menyusun ringkasan narasi. |

### Contoh Request (`POST /monitoring-summary/monthly`)

Parameter `month` (`YYYY-MM`) bersifat opsional. Jika dikosongkan (`{}`), layanan otomatis menghitung **bulan kalender selesai terakhir** pada zona waktu `Asia/Jakarta` (selaras dengan `getAdminAnalytics()` di `apps/web`).

```bash
curl -X POST "http://127.0.0.1:8000/monitoring-summary/monthly" \
  -H "Content-Type: application/json" \
  -d '{"month": "2026-12"}'
```

### Contoh Response (`200 OK`)

```json
{
  "month": "2026-12",
  "summary": "Evaluasi bulanan monitoring patroli kebersihan periode Desember 2026 ...",
  "metrics": {
    "period": { "month": "2026-12", "timezone": "Asia/Jakarta" },
    "has_data": true,
    "overview": {
      "total_reports": 7,
      "compliant_reports": 4,
      "compliance_rate_pct": 57.1
    },
    "shifts": {
      "total_shifts": 8,
      "shifts_with_report": 4,
      "shift_coverage_rate_pct": 50.0
    },
    "validation_distribution": {
      "VALID": 3,
      "TANPA_JADWAL": 1,
      "BUKAN_PETUGAS": 1,
      "DI_LUAR_JAM": 1,
      "MERAGUKAN": 1
    },
    "cv_summary": {
      "classified_reports": 6,
      "status_distribution": { "CLEAN": 4, "MERAGUKAN": 1, "MESSY": 1 }
    }
  },
  "source": "gemini",
  "model_name": "gemini-2.5-flash",
  "fallback_reason": null
}
```

### Ketahanan & Format Output

- Output `summary` berupa **2–3 paragraf teks polos tanpa simbol Markdown**, siap disimpan langsung ke kolom `AnalyticsSummary.summary` dan ditampilkan di halaman `/admin/analytics`.
- Jika model utama terkena `503`/timeout, layanan otomatis mencoba `GEMINI_FALLBACK_MODEL`. Jika semua panggilan Gemini gagal atau data bulan tersebut kosong, layanan tetap mengembalikan `200 OK` dengan ringkasan deterministik (`"source": "fallback"`).

---

## Fitur: Transaction Voucher Recommendation (Machine Learning)

Modul Machine Learning (`transaction_voucher/`) untuk mengklasifikasikan segmen transaksi dan memberikan rekomendasi voucher menggunakan model **Tuned Random Forest** berformat `.joblib` (`scikit-learn`), tanpa memerlukan konversi ONNX.

### Artefak Model

Disimpan di `services/ai/models/`:

- `transaction_voucher_classifier.joblib` — bundel model Tuned Random Forest, urutan 7 fitur input, dan kamus `VOUCHER_RECOMMENDATIONS`.

### Endpoint

| Method | Endpoint                       | Deskripsi                                                                                                             |
| ------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/health`                      | Memeriksa kesiapan model ONNX & Voucher; mengembalikan `200` (`status: "healthy"`) atau `503` (`status: "degraded"`). |
| `POST` | `/transaction-voucher/predict` | Memprediksi segmen transaksi dan mengembalikan rekomendasi voucher.                                                   |

Endpoint prediksi mensyaratkan header `X-Internal-Api-Key`, cocok dengan `AI_INTERNAL_API_KEY`. Jangan expose key ke browser. Service memuat model saat startup. Artefak `.joblib` dapat mengeksekusi kode saat dimuat; gunakan hanya artefak tepercaya dari repository ini.

Semua dependency produksi dikunci di `requirements.txt`. Versi training patch tidak tersedia di notebook atau metadata model; pin `scikit-learn==1.6.1`, `joblib==1.4.2`, `numpy==1.26.4`, dan `pandas==2.2.3` memakai versi yang sudah tercantum di environment proyek. Asumsi ini perlu diverifikasi terhadap environment training sebelum produksi.

Health check tidak memerlukan autentikasi:

```bash
curl "http://127.0.0.1:8000/health"
```

Respons (`200 OK`): `{"status":"healthy","service":"kaktus-coffee-ai","version":"0.1.0","models":{"room_cleanliness":"ok","transaction_voucher":"ok"}}`.

### Contoh Request (`POST /transaction-voucher/predict`)

```bash
curl -X POST "http://127.0.0.1:8000/transaction-voucher/predict" \
  -H "Content-Type: application/json" \
  -H "X-Internal-Api-Key: $AI_INTERNAL_API_KEY" \
  -d '{
    "n_kopi": 2,
    "n_non_kopi": 0,
    "n_makanan_berat": 1,
    "n_snack": 1,
    "total": 145000,
    "jumlah_kelompok_berbeda": 3,
    "rata2_harga_item": 36250
  }'
```

### Menjalankan Tes

Dari direktori `services/ai`:

```bash
python -m pip install -r transaction_voucher/requirements-dev.txt
python -m pytest transaction_voucher/tests
```

### Contoh Response (`200 OK`)

```json
{
  "cluster_id": 2,
  "segment_name": "Combo Explorer",
  "confidence": 0.965,
  "voucher_title": "Voucher Diskon Combo",
  "recommendation": "Berikan diskon 15% untuk pembelian paket minuman + makanan pada kunjungan berikutnya.",
  "reason": "Transaksi memiliki variasi kelompok menu tinggi dengan nilai belanja di atas rata-rata."
}
```

### Evaluasi, Penanganan Imbalance, dan Perbandingan Model

- **Dataset dan pembagian data:** Menggunakan 3.019 transaksi bersih hasil data cleaning dari 3.084 transaksi dummy seed (`notebooks/04_data_understanding_transaction_patterns.ipynb`, file `notebooks/outputs/transaction_features.csv`). Data dibagi 80/20 untuk pelatihan dan pengujian (604 transaksi uji).
- **Penentuan segmen (clustering):** Membandingkan K-Means (`k=4`, Silhouette Score `0.2991`) dengan Agglomerative Clustering Ward (`k=4`, Silhouette Score `0.2824`) pada `ml/transaction-segmentation-model/notebooks/transaction_clustering.ipynb`. K-Means dipilih karena Silhouette Score lebih tinggi, lalu dilengkapi segmen ke-5 (Group / Meeting Order) sehingga total 5 segmen (distribusi: Cluster 0 = 658, Cluster 1 = 678, Cluster 2 = 743, Cluster 3 = 879, Cluster 4 = 61).
- **Penanganan imbalance dan penyetelan hyperparameter:** Karena Cluster 4 hanya berjumlah 61 transaksi (12 sampel pada test set), evaluasi mengutamakan metrik F1-Macro di samping akurasi. Penyetelan hyperparameter pada Random Forest (`n_estimators=200`, `min_samples_split=10`, `max_depth=None`, Best CV F1-Macro `0.9878`) menaikkan recall Cluster 4 dari `0.92` menjadi `1.00` dan F1-score Cluster 4 dari `0.92` menjadi `0.96`.

Perbandingan model klasifikasi pada test set yang sama (604 transaksi; notebook: `ml/transaction-segmentation-model/notebooks/transaction_classification_model.ipynb`):

| Model                             | Accuracy | Macro Precision | Macro Recall | Macro F1 | Weighted F1 | F1 Cluster 4 (Minoritas) |
| :-------------------------------- | :------: | :-------------: | :----------: | :------: | :---------: | :----------------------: |
| Decision Tree                     |   0.98   |      0.97       |     0.97     |   0.97   |    0.98     |           0.92           |
| Random Forest (Baseline)          |   0.98   |      0.97       |     0.97     |   0.97   |    0.98     |           0.92           |
| **Tuned Random Forest (Dipilih)** | **0.99** |    **0.98**     |   **0.99**   | **0.98** |  **0.99**   |         **0.96**         |

- **Alasan pemilihan model:** Tuned Random Forest dipilih karena memperoleh skor tertinggi pada seluruh metrik uji (`Accuracy 0.99`, `Macro F1 0.98`) dan menangani kelas minoritas Cluster 4 lebih baik dibanding Decision Tree maupun Random Forest baseline.
- **Keterbatasan:** Seluruh transaksi pelatihan dan pengujian adalah data dummy seed sehingga segmen dan rekomendasi voucher belum mencerminkan perilaku belanja nyata pelanggan Kaktus Coffee Place.

---

## Automated Testing (`pytest`)

Suite pengujian otomatis (`tests/` dan `transaction_voucher/tests/`) memverifikasi `/health`, Computer Vision (`/room-cleanliness/*`), LLM Monitoring Summary (`/monitoring-summary/monthly`), dan Transaction Voucher (`/transaction-voucher/predict`) secara **offline** (tanpa menyentuh PostgreSQL maupun menghabiskan kuota Gemini API). Workflow GitHub Actions CI juga berjalan otomatis lewat `.github/workflows/ai-ci.yml`.

```bash
# Install dependensi pengembangan & testing
pip install -r requirements-dev.txt

# Jalankan seluruh 37 test
pytest tests transaction_voucher/tests -v
```

---

## Performance Baseline (Pengukuran Lokal)

| Endpoint / Proses                                 | Latency Aktual  | Catatan                                                              |
| :------------------------------------------------ | :-------------: | :------------------------------------------------------------------- |
| `GET /health`                                     |    `~36 ms`     | Cek kesiapan ONNX + Joblib                                           |
| `POST /room-cleanliness/predict` _(JPEG 800×600)_ |   `39–129 ms`   | Inferensi CPU `onnxruntime` (preloaded saat startup)                 |
| Agregasi PostgreSQL (`analytics_ro`)              |    `~93 ms`     | Query _read-only_ 1 bulan kalender WIB                               |
| `POST /monitoring-summary/monthly`                | `3.7–5.4 detik` | Live `gemini-2.5-flash` (hasil di-cache di tabel `AnalyticsSummary`) |

---

## Deployment Produksi (Docker)

Layanan AI dikemas menggunakan `services/ai/Dockerfile` (Python 3.12 slim, kompatibel dengan Railway, Render, Google Cloud Run, Fly.io, dan VPS).

```bash
# Build image produksi
docker build -t kaktus-ai:latest services/ai

# Jalankan container lokal (pakai file .env)
docker run --rm -p 8000:8000 --env-file services/ai/.env kaktus-ai:latest
```

### Checklist Environment Variable Produksi

- `ANALYTICS_DATABASE_URL` — koneksi PostgreSQL _read-only_ (`analytics_ro`) ke database produksi.
- `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-2.5-flash`), `GEMINI_FALLBACK_MODEL` (`gemini-2.5-flash`), `GEMINI_TIMEOUT_SECONDS` (`20`).
- `AI_INTERNAL_API_KEY` — kunci rahasia panjang yang **identik** dengan `apps/web` untuk autentikasi `/transaction-voucher/predict`.
- `CORS_ALLOW_ORIGINS` — URL origin frontend produksi (mis. `https://kaktus.vercel.app`).
- `APP_TIMEZONE` — `Asia/Jakarta`.
