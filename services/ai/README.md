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
