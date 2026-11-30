import { db } from "@/lib/db";

export async function checkRoomAvailability(
  roomIds: string[],
  startsAt: Date,
  endsAt: Date,
  excludeBookingId?: string,
): Promise<boolean> {
  if (roomIds.length === 0) return true;

  const conflicts = await db.bookingRoom.findMany({
    where: {
      roomId: { in: roomIds },
      isActive: true,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      ...(excludeBookingId && {
        bookingId: { not: excludeBookingId },
      }),
    },
    select: {
      id: true,
      roomId: true,
      startsAt: true,
      endsAt: true,
    },
  });

  return conflicts.length === 0;
}

export async function getRoomConflicts(
  roomIds: string[],
  startsAt: Date,
  endsAt: Date,
) {
  return db.bookingRoom.findMany({
    where: {
      roomId: { in: roomIds },
      isActive: true,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    include: {
      room: { select: { name: true, slug: true } },
      booking: { select: { code: true, status: true } },
    },
  });
}
