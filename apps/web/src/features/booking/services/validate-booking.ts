import { db } from "@/lib/db";
import { checkRoomAvailability } from "@/lib/room-availability";
import { validateRoomCombination } from "@/lib/room-rules";
import type { Room } from "@prisma/client";

export async function validateBookingRequest(input: {
  packageId: string;
  guestCount?: number;
  startsAt: Date;
  endsAt: Date;
  excludeBookingId?: string;
}): Promise<
  | { valid: true; roomsToBook: Room[]; totalCapacity: number }
  | { valid: false; error: string }
> {
  const pkg = await db.package.findUnique({
    where: { id: input.packageId },
    include: {
      rooms: true,
      config: {
        include: {
          items: {
            include: { room: true },
          },
        },
      },
    },
  });

  if (!pkg || !pkg.isActive) {
    return { valid: false, error: "Paket tidak ditemukan atau tidak aktif" };
  }
  if (pkg.config && !pkg.config.isActive) {
    return { valid: false, error: "Konfigurasi ruangan sedang tidak tersedia" };
  }

  let roomsToBook: Room[];
  if (pkg.config) {
    roomsToBook = pkg.config.items.map((item) => item.room);
  } else {
    roomsToBook = pkg.rooms;
  }

  if (roomsToBook.length === 0) {
    return { valid: false, error: "Paket tidak memiliki ruangan yang valid" };
  }

  const unavailableRooms = roomsToBook.filter((r) => !r.isActive);
  if (unavailableRooms.length > 0) {
    return {
      valid: false,
      error: `Ruangan ${unavailableRooms.map((r) => r.name).join(", ")} sedang maintenance`,
    };
  }

  const combinationCheck = validateRoomCombination(
    roomsToBook.map((r) => r.slug),
  );
  if (!combinationCheck.valid) {
    return {
      valid: false,
      error: combinationCheck.error ?? "Kombinasi ruangan tidak valid",
    };
  }

  const available = await checkRoomAvailability(
    roomsToBook.map((r) => r.id),
    input.startsAt,
    input.endsAt,
    input.excludeBookingId,
  );

  if (!available) {
    return {
      valid: false,
      error: "Ruangan tidak tersedia pada jadwal tersebut",
    };
  }

  const totalCapacity = roomsToBook.reduce(
    (sum, r) => sum + (r.maxGuestCount || r.capacity),
    0,
  );

  if (input.guestCount && input.guestCount > totalCapacity) {
    return {
      valid: false,
      error: `Kapasitas maksimal ${totalCapacity} orang`,
    };
  }

  return { valid: true, roomsToBook, totalCapacity };
}
