import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { BookingStatus } from "@prisma/client";
import { expireBookingIfDue } from "@/features/booking/services/hold-expiry";

export const getBookableRoomsAndAddons = unstable_cache(
  async () => {
    const [rooms, addons, roomConfigurations] = await Promise.all([
      db.room.findMany({
        where: { isActive: true, isBookable: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          slug: true,
          name: true,
          areaFloor: true,
          capacity: true,
          maxGuestCount: true,
          hourlyRate: true,
          description: true,
          imageUrl: true,
          images: true,
        },
      }),
      db.addon.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          price: true,
          description: true,
        },
      }),
      db.roomConfiguration.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          totalCapacity: true,
          description: true,
          imageUrl: true,
          images: true,
          items: { select: { roomId: true } },
        },
        orderBy: { totalCapacity: "asc" },
      }),
    ]);

    return {
      rooms,
      addons,
      roomConfigurations: roomConfigurations.map((cfg) => ({
        id: cfg.id,
        name: cfg.name,
        totalCapacity: cfg.totalCapacity,
        description: cfg.description,
        imageUrl: cfg.imageUrl,
        images: cfg.images,
        roomIds: cfg.items.map((item) => item.roomId),
      })),
    };
  },
  ["bookable-rooms-and-addons"],
  { tags: ["catalog-master"], revalidate: 300 },
);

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

export async function getBookedDateCountsForMonth(
  monthStr: string,
): Promise<Record<string, number>> {
  const [yearStr, monthNumStr] = monthStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthNumStr);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;

  const monthStart = new Date(
    `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01T00:00:00+07:00`,
  );
  const monthEnd = new Date(
    `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}-01T00:00:00+07:00`,
  );
  const now = new Date();

  const activeBookingRooms = await db.bookingRoom.findMany({
    where: {
      isActive: true,
      startsAt: { lt: monthEnd },
      endsAt: { gt: monthStart },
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
      startsAt: true,
    },
  });

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const counts: Record<string, number> = {};
  for (const item of activeBookingRooms) {
    const key = formatter.format(item.startsAt);
    counts[key] = (counts[key] ?? 0) + 1;
  }

  return counts;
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
      fnbItems: {
        include: { fnbPackage: true },
        orderBy: { createdAt: "asc" },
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
