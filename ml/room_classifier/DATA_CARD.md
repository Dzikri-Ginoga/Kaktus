# Data Card: Room Classifier (clean vs messy)

Dataset klasifikasi kebersihan/kerapian ruangan untuk modul AI proyek Capstone **Kaktus**.
Foto **tidak disimpan di repo ini**. Repo hanya berisi script, manifest, dan dokumen ini.

> Status: draf. Satu bagian `TODO` tersisa: cek berkas `LICENSE` di repo GitHub asal dataset Kaggle.

## 1. Tujuan dan batasan penggunaan

- Tujuan: baseline klasifikasi `clean` / `messy` untuk memeriksa laporan patroli worker.
- **Bukan** pengganti penilaian lima aspek `MonitoringReport` (kebersihan, furnitur, colokan, AC, tanaman).
  Label `clean`/`messy` hanya mencakup kerapian umum ruangan.
- Foto sumber bukan dari ruang meeting Kaktus. Performa pada data ini **tidak** mewakili performa di Kaktus.
  Evaluasi akhir wajib memakai foto Kaktus sendiri.

## 2. Sumber data

Sepuluh arsip publik digabung. Sembilan dari Roboflow Universe (lisensi tertera **CC BY 4.0** di README
masing-masing arsip) dan satu dari Kaggle.

| Arsip | Sumber | Pemetaan label | Lisensi |
|---|---|---|---|
| `archive.zip` | Kaggle, *Messy vs Clean Room* oleh Guanqiao Ding (berasal dari https://github.com/GuanqiaoDing/messy-room-classifier). https://www.kaggle.com/datasets/cdawn1/messy-vs-clean-room | folder `clean` / `messy` (hanya `train` + `val` yang dipakai) | **Unknown** (tertulis di halaman Kaggle) |
| `Clean Vs Messy Room.v1i.folder.zip` | https://universe.roboflow.com/computer-vision-raspberry-pi/clean-vs-messy-room | folder `clean` / `messy` | CC BY 4.0 |
| `Messy Imgs.v1i.tensorflow.zip` | https://universe.roboflow.com/sds-first-workspace/messy-imgs | seluruhnya `messy` | CC BY 4.0 |
| `Messy Kitchen.v1-roboflow-instant-1--eval-.tensorflow.zip` | https://universe.roboflow.com/karanpreets-workspace/messy-kitchen | seluruhnya `messy` (dapur) | CC BY 4.0 |
| `messy room.v5i.tensorflow.zip` | https://universe.roboflow.com/sasya-0ullp/messy-room-y5qsc | seluruhnya `messy` | CC BY 4.0 |
| `room.v1i.tensorflow.zip` | https://universe.roboflow.com/so-d4hcz/room-ag57t | `unlabeled` (dilabeli CLIP) | CC BY 4.0 |
| `Room Qualifier.v3i.folder.zip` | https://universe.roboflow.com/murland/room-qualifier | `high`/`super_high` → clean; `low`/`super_low` → messy; `medium` → unlabeled | CC BY 4.0 |
| `MessyClean_classifier.v2i.folder.zip` | https://universe.roboflow.com/capstone-wmn4x/messyclean_classifier | folder `clean` / `messy` | CC BY 4.0 |
| `Unclean Room.v1i.tensorflow.zip` | https://universe.roboflow.com/loc-60-9pvlt/unclean-room | seluruhnya `messy` | CC BY 4.0 |
| `--.v5i.tfrecord.zip` | https://universe.roboflow.com/sasya-0ullp/-xvxsk | label dari `label_map.pbtxt`, selain itu `unlabeled` | CC BY 4.0 |

Catatan:
- `dataset_dump_minimal` dan `dataset_train_strict` adalah **hasil olahan** dari kesepuluh arsip di atas,
  bukan arsip sumber tersendiri.
- Dua arsip berasal dari pengunggah yang sama (`sasya-0ullp`) dan kemungkinan berisi foto yang tumpang tindih.
  Duplikat lintas sumber ditangani oleh tahap deduplikasi, tetapi perlu diperiksa di manifest.
- **`archive.zip` berlisensi Unknown dan dataset-nya kecil** (deskripsi publiknya: 192 foto train, 20 val, 10 test),
  jadi maksimal sekitar 212 foto (kurang dari 8% pool) berasal dari sini. Tanpa lisensi yang jelas, foto-foto ini
  hanya dipakai untuk pelatihan internal dan **tidak boleh disebarkan ulang**. `TODO`: cek berkas `LICENSE`
  di repo GitHub asalnya.
- Lisensi di Roboflow adalah klaim pengunggah. Hak cipta foto aslinya bisa berbeda. Karena itu foto tidak
  disebarkan lewat repo, dan folder Drive diatur **Restricted**.

## 3. Perubahan terhadap data sumber (syarat atribusi CC BY 4.0)

Foto diubah ukurannya (sisi terpanjang maks. 1024 px), disimpan ulang sebagai JPEG kualitas 92, diberi nama
numerik, dan sebagian dibuang oleh filter di bawah. Label sumber dipetakan ulang seperti tabel di atas.

## 4. Pipeline pembuatan

Urutan menjalankan (jangan dibalik; `process_dataset.py` menghapus folder output setiap dijalankan):

1. `process_dataset.py`: ekstraksi, filter resolusi, buang sudut padding rotasi Roboflow, buang foto blur/pixelated,
   deduplikasi pHash, penilaian zero-shot OpenCLIP (`ViT-B-32`, `laion2b_s34b_b79k`). Menghasilkan
   `dataset_dump_minimal` (semua yang lolos filter longgar) dan `dataset_train_strict` (200 clean + 200 messy
   terkurasi).
2. `fix_cutmix.py`: membuang foto dengan tempelan CutMix dari `dataset_train_strict` dan mengisi ulang dari dump.
3. `build_manifest.py`: menggabungkan dump + strict, mengelompokkan foto mirip, membuang group berlabel campuran,
   lalu membagi train/val/test per group.

## 5. Split

- 80/10/10 per **group** (bukan per foto), stratified per label, `seed=42`.
- Group dibentuk dari kemiripan embedding CLIP (cosine ≥ 0.90, average-linkage).
- Kolom `in_strict` menandai foto dari subset kurasi. Laporkan metrik subset ini terpisah.
- Hasil (2.751 foto setelah 2 foto berlabel campuran dibuang; 2.278 group; group terbesar 9 foto):

  | split | clean | messy | in_strict (clean / messy) |
  |---|---|---|---|
  | train | 1.784 | 417 | 167 / 163 |
  | val | 223 | 52 | 10 / 18 |
  | test | 223 | 52 | 23 / 19 |

- Sekitar 17% foto punya kembaran (2.753 foto menjadi 2.278 group). Tanpa split per group, kembaran ini akan
  jatuh di split yang berbeda.

## 6. Keterbatasan yang diketahui

- **Label sebagian dari model, bukan manusia.** Foto `unlabeled` dan kelas `medium` dilabeli CLIP. Strict diurutkan
  berdasarkan keyakinan CLIP sehingga condong ke contoh mudah. Metrik di strict cenderung optimistis.
- **Gaya foto bisa berkorelasi dengan label.** Sebagian foto clean berasal dari katalog properti, sedangkan foto messy
  umumnya jepretan biasa. Periksa tabel sumber x label sebelum menyimpulkan model "mengerti kerapian".
- **Domain berbeda.** Banyak foto kamar tidur dan dapur rumah, bukan ruang meeting kafe.
- **Kelas timpang** (dump: 2.231 clean vs 522 messy). Gunakan class weight dan laporkan F1/PR-AUC.
- Val dan test untuk `messy` hanya ±52 foto. Laporkan interval kepercayaan (bootstrap).

## 7. Reproduksi

Script dijalankan **dari folder data** (folder yang berisi 10 arsip ZIP), bukan dari dalam repo. Hasilnya
(`dataset_*`, `_temp_extract/`) dibuat di folder itu. Jadi foto tidak pernah berada di dalam repo.

```bash
# 1. letakkan 10 arsip ZIP di sebuah folder data, lalu dari folder itu:
python /path/ke/Kaktus/ml/room_classifier/scripts/process_dataset.py
python /path/ke/Kaktus/ml/room_classifier/scripts/fix_cutmix.py
python /path/ke/Kaktus/ml/room_classifier/scripts/build_manifest.py \
  --dump dataset_dump_minimal --strict dataset_train_strict --out manifest.csv
```

Dependensi: `pip install -r ml/room_classifier/requirements.txt`.

Foto hasil olahan (`dataset_dump_minimal`, `dataset_train_strict`) bisa diunduh dari folder Drive tim
(akses **terbatas**, minta akses ke pemilik):
https://drive.google.com/drive/folders/1Xy1ieVs6iVRLw0sgVnMViJc1GuhJjE43
