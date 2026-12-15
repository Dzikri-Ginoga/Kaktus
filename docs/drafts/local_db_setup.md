# Local Database Copy Setup

Status: **belum dijalankan oleh agent**. Semua perintah ini dijalankan oleh operator.

Postgres lokal tersedia pada mesin ini via Docker `postgres:16-alpine` (`kaktus_coffee_postgres`) pada `127.0.0.1:5433`.

Sumber salinan adalah database lokal `kaktus_coffee_db`. Database tujuan salinan harus berakhiran `_copy` atau `_test` (contoh: `kaktus_coffee_db_copy`).

## Salinan Data untuk Migration Testing

Jalankan dari mesin operator. Simpan dump di luar repository.

```powershell
pg_dump -Fc -h localhost -p 5433 -U kaktus_admin kaktus_coffee_db -f "D:\backups\kaktus_coffee_before_retry_chain.dump"
createdb -h localhost -p 5433 -U kaktus_admin kaktus_coffee_db_copy
pg_restore --no-owner --no-privileges -h localhost -p 5433 -U kaktus_admin -d kaktus_coffee_db_copy "D:\backups\kaktus_coffee_before_retry_chain.dump"
```

Format URL lokal yang harus diberikan:

```text
postgresql://kaktus_admin:****@localhost:5433/kaktus_coffee_db_copy
```

## Jika Perlu Membuat Test DB Kosong

```powershell
createdb -h localhost -p 5433 -U kaktus_admin kaktus_coffee_db_test
```

Jangan jalankan `migrate dev`, `migrate reset`, `db push`, `db execute`, atau `migrate deploy` sebelum operator menulis: `IZIN MIGRATE LOKAL`.
