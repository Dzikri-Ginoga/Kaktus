# Worker Dummy Seeder (1 Sep - 30 Nov 2026)

Seeder ini memasukkan data fiktif worker, shift, dan laporan monitoring ke database **pengembangan lokal** (dev DB, menolak DB test dan produksi).

## Aturan Keamanan & Desain

1. **Guard lokal**: Database harus di `localhost` / `127.0.0.1` dan `NODE_ENV` bukan `production`. Nama database tidak boleh mengandung kata `"test"`.
2. **Identifikasi Seed**: Semua user worker berdomain `seed-worker-NN@seed.kaktus.test` dengan nama berawalan `[Seed]`. Shift dan laporan ditandai dengan awalan `[Seed]` di kolom `notes`.
3. **Idempotensi**: Dijalankan dua kali tidak menggandakan data (upsert worker, cek shift unik berdasarkan worker+start+end, cek report berdasarkan shift+note).
4. **Mode Operasi**:
   - `npm run seed:worker:dry` — hanya menghitung dan menampilkan rencana.
   - `npm run seed:worker` — menjalankan seed.
   - `npm run seed:worker:reset` — menghapus data seed dalam satu transaksi (anak dulu: laporan, shift, user yang tidak memiliki FK eksternal) dengan verifikasi baris terhapus.
