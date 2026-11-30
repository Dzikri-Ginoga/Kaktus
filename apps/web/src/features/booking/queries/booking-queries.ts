import { db } from "@/lib/db";
import { BookingStatus } from "@prisma/client";
import { expireBookingIfDue } from "@/features/booking/services/hold-expiry";

export async function getBookableRoomsAndAddons() {
  const [rooms, addons] = await Promise.all([
    db.room.findMany({
      where: { isActive: true, isBookable: true },
      orderBy: { name: "asc" },
    }),
    db.addon.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return { rooms, addons };
}

export interface BookedSlotItem {
  roomId: string;
  startsAt: string;
  endsAt: string;
}

export async function getBookedSlotsForDate(
  dateStr: string,
): Promise<BookedSlotItem[]> {
  // Rentang hari dalam Asia/Jakarta (UTC+7)
  const dayStart = new Date(`${dateStr}T00:00:00+07:00`);
  const dayEnd = new Date(`${dateStr}T23:59:59+07:00`);
  const now = new Date();

  const activeBookingRooms = await db.bookingRoom.findMany({
    where: {
      isActive: true,
      startsAt: { lt: dayEnd },
      endsAt: { gt: dayStart },
      booking: {
        OR: [
          { status: BookingStatus.CONFIRMED },
          {
            status: BookingStatus.HOLD,
            holdExpiresAt: { gt: now },
          },
        ],
      },
    },
    select: {
      roomId: true,
      startsAt: true,
      endsAt: true,
    },
  });

  return activeBookingRooms.map((item) => ({
    roomId: item.roomId,
    startsAt: item.startsAt.toISOString(),
    endsAt: item.endsAt.toISOString(),
  }));
}

export async function getBookingByCode(rawCode: string) {
  const normalizedCode = rawCode.trim().toUpperCase();

  const existing = await db.booking.findUnique({
    where: { code: normalizedCode },
    select: { id: true, status: true },
  });
  if (existing?.status === BookingStatus.HOLD) {
    await expireBookingIfDue(existing.id);
  }

  const booking = await db.booking.findUnique({
    where: { code: normalizedCode },
    include: {
      rooms: {
        include: { room: true },
      },
      addons: {
        include: { addon: true },
      },
      payments: {
        orderBy: { createdAt: "desc" },
      },
      events: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return booking;
}
