# Room Cleanliness Classifier Model Card

Modul pelatihan dan eksperimen klasifikasi citra biner (`CLEAN` vs `MESSY`) untuk mendukung otomasi pengecekan kerapian ruangan pada proyek Capstone **Kaktus Coffee**.

## Lokasi File

- **Notebook eksperimen & ekspor:** `notebooks/Image_Classification_Kaktus.ipynb`
- **Artefak produksi:** `services/ai/models/efficientnetv2b0.onnx` & `services/ai/models/model_metadata.json`
- **Dokumentasi dataset:** `ml/room_classifier/DATA_CARD.md`

## Ringkasan Model

- **Nama model:** `kaktus_efficientnetv2b0`
- **Tugas:** Binary Image Classification (`0 = CLEAN`, `1 = MESSY`)
- **Arsitektur:** EfficientNetV2B0 (Transfer Learning + Two-Stage Fine-Tuning)
- **Format produksi:** ONNX (`efficientnetv2b0.onnx`, CPU inference via `onnxruntime`)

## Performa Evaluasi (Test Set)

| Metrik              | Nilai      |
| ------------------- | ---------- |
| PR-AUC              | `0.9932`   |
| ROC-AUC             | `0.9985`   |
| Log Loss            | `0.0432`   |
| F1-Score (`@ 0.50`) | `0.9811`   |
| Latensi CPU (Mean)  | `22.04 ms` |
| Latensi CPU (P95)   | `24.37 ms` |

## Kontrak Input, Preprocessing & Output

Agar hasil inferensi di server identik dengan evaluasi notebook, setiap gambar diproses dengan urutan berikut:

1. Koreksi orientasi EXIF (`ImageOps.exif_transpose`).
2. Konversi warna ke `RGB`.
3. _Resize_ ke `224 × 224` piksel (`BILINEAR`).
4. Konversi ke array `float32` dengan rentang piksel `[0.0, 255.0]` (normalisasi internal sudah tertanam di dalam grafik EfficientNetV2B0).
5. Tensor input: `image_input:0` dengan bentuk `(1, 224, 224, 3)`.
6. Tensor output: `Identity:0` berupa probabilitas skalar kelas `MESSY` (`prob_messy` ∈ `[0, 1]`).

### Kebijakan Threshold

- `CLEAN`: `prob_messy < 0.35`
- `MERAGUKAN`: `0.35 <= prob_messy < 0.65` (diarahkan ke peninjauan manual)
- `MESSY`: `prob_messy >= 0.65`

## Batasan Penggunaan

- Model hanya menilai kerapian visual ruangan secara umum, bukan pengganti pengecekan lima aspek detail pada `MonitoringReport` (kebersihan spesifik, furnitur, colokan, AC, tanaman).
- Dataset pelatihan berasal dari kompilasi dataset publik (lihat `ml/room_classifier/DATA_CARD.md`). Validasi berkala dengan foto asli ruang Kaktus tetap disarankan untuk memantau _domain shift_ (pencahayaan, sudut kamera, tata letak).
