import { db } from "@/lib/db";
import { getEffectiveBookingStatus } from "@/features/booking/services/hold-expiry";

export async function getHomeData() {
  const [rooms, roomConfigurations, menuItems, reviews] = await Promise.all([
    db.room.findMany({
      where: { isActive: true, isBookable: true },
      orderBy: { name: "asc" },
    }),
    db.roomConfiguration.findMany({
      where: { isActive: true },
      orderBy: { totalCapacity: "asc" },
      include: {
        items: { select: { roomId: true } },
      },
    }),
    db.menuItem.findMany({
      where: { isAvailable: true },
      take: 4,
      orderBy: { name: "asc" },
    }),
    db.review.findMany({
      where: { isPublished: true },
      take: 6,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true } },
      },
    }),
  ]);

  return { rooms, roomConfigurations, menuItems, reviews };
}

export async function getMenuCatalog() {
  const [menuItems, reviews] = await Promise.all([
    db.menuItem.findMany({
      where: { isAvailable: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    db.review.findMany({
      where: { isPublished: true },
      take: 20,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true } },
      },
    }),
  ]);

  return { menuItems, reviews };
}

export async function getMenuItemById(id: string) {
  const item = await db.menuItem.findUnique({
    where: { id },
  });

  if (!item) return null;

  const reviews = await db.review.findMany({
    where: {
      isPublished: true,
      menuName: item.name,
    },
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { name: true } },
    },
  });

  return { item, reviews };
}

export async function getCustomerBookings(userId: string) {
  const bookings = await db.booking.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      rooms: { include: { room: true } },
      payments: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  return bookings.map((booking) => ({
    ...booking,
    status: getEffectiveBookingStatus(booking.status, booking.holdExpiresAt),
  }));
}
