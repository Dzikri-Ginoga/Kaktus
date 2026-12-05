# AI Services (FastAPI) - Kaktus Coffee

Layanan AI microservice untuk:

1. Rekomendasi menu kopi & pairing ruangan cerdas (Collaborative Filtering / LLM).
2. Estimasi okupansi dan peramalan load ruangan.
3. Otomasi evaluasi kepatuhan monitoring ruangan (Computer Vision / Multimodal AI).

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
