# Dokumentasi Basis Data & Aturan Transaksi Kaktus Coffee

## 1. Skema Basis Data

Basis data Kaktus Coffee menggunakan PostgreSQL dengan Prisma ORM. Skema dirancang untuk mendukung operasional kafe spesialti dan ruang kolaborasi yang fleksibel (multi-room booking, hold slot 45 menit, loyalty ledger, dan pelaporan kepatuhan shift worker).

### Entitas Utama

- **SystemSetting**: Konfigurasi dinamis operasional (durasi hold 45 menit, nomor WhatsApp admin, kelipatan poin loyalty).
- **User**: Pengguna sistem dengan peran `ADMIN`, `WORKER`, atau `MEMBER` (nomor HP unik, email opsional untuk integrasi kasir POS).
- **Room**: Ruangan kolaborasi (`Monstera A`, `Cactus B`, `Loft C`, `GKR`, serta area non-bookable untuk patroli: `Indoor Lt 1`, `Outdoor Belakang`). Dilengkapi `qrToken` untuk dipindai kamera worker.
- **Package**: Paket sewa berdurasi (Half-Day 4 jam, Full-Day 8 jam).
- **Addon**: Fasilitas tambahan berbayar (proyektor HDMI/Type-C, whiteboard kaca, mikrofon wireless).
- **MenuItem**: Menu kopi spesialti, signature mocktail/latte, dan artisan pastry kafe.
- **Booking**: Entitas utama reservasi yang mencakup status siklus hidup (`HOLD`, `CONFIRMED`, `EXPIRED`, `CANCELLED`, `COMPLETED`), rincian subtotal, diskon voucher, total bersih, dan catatan khusus.
- **BookingRoom**: Relasi per-ruangan per-booking yang menyimpan salinan `startsAt`, `endsAt`, dan flag `isActive` untuk penegakan exclusion constraint anti double-booking.
- **BookingAddon**: Rincian fasilitas tambahan yang dipesan beserta kuantitas dan harga saat transaksi.
- **Payment / Invoice**: Pencatatan pembayaran lunas, nomor invoice resmi `INV-YYYYMM-XXXX`, metode pembayaran (QRIS, Transfer BCA), dan admin kasir pencatat.
- **BookingEvent**: Audit trail riwayat perjalanan reservasi (HOLD dibuat, pembayaran diverifikasi, dll).
- **PointLedger**: Buku besar poin loyalty (akumulasi `SUM(delta)`), menjamin auditabilitas tanpa kolom saldo statis.
- **VoucherTier & VoucherRedemption**: Penukaran poin member menjadi kupon potongan harga dengan masa berlaku.
- **WorkerShift & MonitoringReport**: Pengawasan kebersihan, kepatuhan shift, dan kesiapan fasilitas ruangan dengan validasi otomatis 5 skenario (`VALID`, `TANPA_JADWAL`, `BUKAN_PETUGAS`, `DI_LUAR_JAM`, `MERAGUKAN`), skor AI computer vision, serta verifikasi supervisor.
- **Review**: Ulasan bintang 1–5 pelanggan untuk ruangan dan menu kafe.

---

## 2. Pencegahan Slot Bentrok (Exclusion & Check Constraints)

Untuk menjamin tidak terjadi _double booking_ pada ruangan yang sama di rentang waktu yang beririsan (termasuk kasus race condition pada pemesanan bersamaan), penegakan integritas data dilakukan pada level **PostgreSQL Engine**.

### A. Ekstensi `btree_gist`

Diaktifkan pada migrasi kustom:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
```

### B. GiST Exclusion Constraint pada `BookingRoom`

```sql
ALTER TABLE "BookingRoom"
  ADD CONSTRAINT "no_overlapping_active_room_bookings"
  EXCLUDE USING gist (
    "roomId" WITH =,
    tstzrange("startsAt", "endsAt") WITH &&
  )
  WHERE ("isActive");
```

- `"roomId" WITH =`: Ruangan yang sama.
- `tstzrange("startsAt", "endsAt") WITH &&`: Rentang waktu yang beririsan (overlap).
- `WHERE ("isActive")`: Hanya berlaku untuk baris ruangan yang berstatus **aktif**.

### C. Check Constraints

1. Waktu berakhir harus lebih besar dari waktu mulai:
   ```sql
   ALTER TABLE "Booking"
     ADD CONSTRAINT "booking_ends_after_starts"
     CHECK ("endsAt" > "startsAt");

   ALTER TABLE "BookingRoom"
     ADD CONSTRAINT "booking_room_ends_after_starts"
     CHECK ("endsAt" > "startsAt");
   ```
2. Rating ulasan dibatasi antara 1 dan 5:
   ```sql
   ALTER TABLE "Review"
     ADD CONSTRAINT "review_rating_range"
     CHECK ("rating" >= 1 AND "rating" <= 5);
   ```

---

## 3. Aturan Transaksi Aplikasi (HOLD, EXPIRED, CANCELLED)

> [!IMPORTANT]
> **ATURAN MUTLAK APLIKASI**:
> Saat sebuah booking mengalami perubahan status menjadi **`EXPIRED`** (melewati batas hold 45 menit) atau **`CANCELLED`** (dibatalkan oleh tamu atau admin), aplikasi **WAJIB** mengubah seluruh kolom `BookingRoom.isActive` yang terkait menjadi `false` **DALAM TRANSAKSI YANG SAMA** (`prisma.$transaction`).

### Contoh Implementasi Server Action / Service:

```typescript
import { db } from "@/lib/db";
import { BookingStatus, BookingEventType } from "@prisma/client";

export async function expireOrCancelBooking(
  bookingId: string,
  newStatus: BookingStatus.EXPIRED | BookingStatus.CANCELLED,
  note?: string,
) {
  return await db.$transaction(async (tx) => {
    // 1. Update status booking utama
    const booking = await tx.booking.update({
      where: { id: bookingId },
      data: { status: newStatus },
    });

    // 2. Nonaktifkan seluruh baris slot ruangan agar exclusion constraint melepas blokir
    await tx.bookingRoom.updateMany({
      where: { bookingId: bookingId },
      data: { isActive: false },
    });

    // 3. Catat event log pada audit trail
    await tx.bookingEvent.create({
      data: {
        bookingId: bookingId,
        type:
          newStatus === BookingStatus.EXPIRED
            ? BookingEventType.EXPIRED
            : BookingEventType.CANCELLED,
        note: note ?? `Booking status changed to ${newStatus}`,
      },
    });

    return booking;
  });
}
```

Dengan aturan ini:

- Slot ruangan yang sedang ditahan (`HOLD`) berstatus `isActive: true` sehingga tamu lain tidak dapat memesan ruangan tersebut di jam yang sama.
- Begitu booking kadaluarsa atau dibatalkan, `isActive` berubah menjadi `false`, sehingga exclusion constraint PostgreSQL secara instan membebaskan slot untuk pelanggan berikutnya.

---

## 4. Konfigurasi Role Baca-Saja (`analytics_ro`) untuk Data Science

Untuk kebutuhan analisis data dan machine learning tim Data Science tanpa risiko modifikasi data produksi, telah disediakan role database dengan hak akses baca-saja (_read-only_).

### Script Provisioning SQL:

```sql
-- 1. Buat role pengguna
CREATE ROLE analytics_ro WITH LOGIN PASSWORD 'analytics_ro_secret_123';

-- 2. Berikan izin koneksi ke database kaktus_coffee_db
GRANT CONNECT ON DATABASE kaktus_coffee_db TO analytics_ro;

-- 3. Berikan izin pembacaan skema public
GRANT USAGE ON SCHEMA public TO analytics_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO analytics_ro;

-- 4. Pastikan tabel baru di masa mendatang otomatis dapat dibaca
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO analytics_ro;
```

### Connection String untuk Notebook Data Science:

```env
ANALYTICS_DATABASE_URL="postgresql://analytics_ro:analytics_ro_secret_123@localhost:5432/kaktus_coffee_db?schema=public"
```

_(Catatan: ganti port ke 5433 jika berjalan pada instance lokal terisolasi)._
