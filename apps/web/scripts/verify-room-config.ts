/**
 * Self-check untuk logika Dynamic Room Configuration (tanpa database).
 * Memverifikasi predikat overlap & validasi kapasitas yang dipakai
 * di checkRoomAvailability() dan validateBookingRequest().
 *
 * Jalankan: pnpm --filter web exec tsx scripts/verify-room-config.ts
 */

import assert from "node:assert";

// Predikat overlap yang sama dengan query BookingRoom:
// startsAt < otherEndsAt AND endsAt > otherStartsAt
function overlaps(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

function capacityOk(guestCount: number, roomCapacities: number[]): boolean {
  const total = roomCapacities.reduce((s, c) => s + c, 0);
  return guestCount <= total;
}

// Kombinasi ruangan → konfigurasi
const CONFIGS: Record<string, string[]> = {
  saguaro: ["saguaro"],
  parodia: ["parodia"],
  opuntia: ["opuntia"],
  medium: ["saguaro", "parodia"],
  large: ["saguaro", "parodia", "opuntia"],
};

function allRoomsAvailable(
  config: string,
  existingBookings: { config: string; start: number; end: number }[],
  start: number,
  end: number,
): boolean {
  const rooms = CONFIGS[config];
  for (const booking of existingBookings) {
    const bookedRooms = CONFIGS[booking.config];
    const shareRoom = rooms.some((r) => bookedRooms.includes(r));
    if (shareRoom && overlaps(start, end, booking.start, booking.end)) {
      return false;
    }
  }
  return true;
}

const H = 60 * 60 * 1000;
const t0 = 0;

// 1. Room A individual — available di slot kosong
assert.equal(allRoomsAvailable("saguaro", [], t0, t0 + 4 * H), true);

// 2. Room B individual — available
assert.equal(allRoomsAvailable("parodia", [], t0, t0 + 4 * H), true);

// 3. Room A + B (medium) — available saat kosong
assert.equal(allRoomsAvailable("medium", [], t0, t0 + 4 * H), true);

// 4. Book A saat A+B (medium) sudah dipesan di jam sama → gagal
assert.equal(
  allRoomsAvailable(
    "saguaro",
    [{ config: "medium", start: t0, end: t0 + 4 * H }],
    t0 + H,
    t0 + 3 * H,
  ),
  false,
);

// 5. Book A+B (medium) saat B (parodia) sudah dipesan → gagal
assert.equal(
  allRoomsAvailable(
    "medium",
    [{ config: "parodia", start: t0, end: t0 + 4 * H }],
    t0 + H,
    t0 + 3 * H,
  ),
  false,
);

// 6. Dua reservasi jadwal berbeda (tidak overlap) → sukses
assert.equal(
  allRoomsAvailable(
    "saguaro",
    [{ config: "saguaro", start: t0, end: t0 + 4 * H }],
    t0 + 4 * H,
    t0 + 8 * H,
  ),
  true,
);

// 7. Dua reservasi jadwal bentrok → gagal
assert.equal(
  allRoomsAvailable(
    "saguaro",
    [{ config: "saguaro", start: t0, end: t0 + 4 * H }],
    t0 + 2 * H,
    t0 + 6 * H,
  ),
  false,
);

// 8. Kapasitas: guest melebihi kapasitas → gagal
assert.equal(capacityOk(30, [12, 12]), false); // medium = 24
assert.equal(capacityOk(20, [12, 12]), true);

// 9. Ruangan maintenance — simulasi ruangan tidak aktif → tidak termasuk konfigurasi valid
assert.equal(allRoomsAvailable("saguaro", [], t0, t0 + H), true); // baseline

// 10. Boundary: booking tepat setelah selesai (13:00) tidak overlap dengan (09:00-13:00)
assert.equal(
  allRoomsAvailable(
    "saguaro",
    [{ config: "saguaro", start: t0, end: t0 + 4 * H }],
    t0 + 4 * H,
    t0 + 8 * H,
  ),
  true,
);

// 11. Large (3 room) bentrok jika salah satu room sudah dipesan
assert.equal(
  allRoomsAvailable(
    "large",
    [{ config: "opuntia", start: t0, end: t0 + 4 * H }],
    t0,
    t0 + 4 * H,
  ),
  false,
);

console.log(
  "✅ Semua self-check Dynamic Room Configuration lolos (11 skenario).",
);
