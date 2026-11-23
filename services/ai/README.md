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
# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate

# Install dependensi
pip install -r requirements.txt

# Jalankan service dalam mode dev
uvicorn main:app --reload --port 8000
```
