# Data Science Exploration Notebooks

Folder ini dikhususkan untuk tim **Data Science Specialist** guna melakukan analisis eksploratif data (EDA), peramalan okupansi ruangan, segmentasi pelanggan (RFM), dan evaluasi sentimen ulasan.

## Konvensi

1. Beri nama notebook dengan format nomor urut dan topik, contoh:
   - `01_eda_booking_patterns.ipynb`
   - `02_occupancy_forecasting.ipynb`
   - `03_customer_segmentation_rfm.ipynb`
2. Simpan artefak model atau serialisasi pipeline ke folder `services/ai/models/` (jangan commit dataset raw yang berisi informasi sensitif).
3. Gunakan koneksi PostgreSQL baca-saja (`analytics_ro`) sesuai panduan di `docs/database.md`.
