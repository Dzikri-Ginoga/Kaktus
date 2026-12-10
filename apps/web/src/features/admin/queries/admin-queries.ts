import { BookingStatus, PaymentStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getEffectiveBookingStatus } from "@/features/booking/services/hold-expiry";

export async function getAdminDashboardData() {
  const now = new Date();
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);

  const activeBooking = {
    OR: [
      { status: BookingStatus.CONFIRMED },
      { status: BookingStatus.HOLD, holdExpiresAt: { gt: now } },
    ],
  };

  const [
    todayBookings,
    activeBookings,
    activeMembers,
    shifts,
    rooms,
    recentBookings,
    urgentHolds,
    overdueReports,
  ] = await Promise.all([
    db.booking.count({
      where: { startsAt: { gte: dayStart, lt: dayEnd }, ...activeBooking },
    }),
    db.booking.count({ where: activeBooking }),
    db.user.count({ where: { role: "MEMBER", isActive: true } }),
    db.workerShift.count({
      where: { startsAt: { gte: dayStart, lt: dayEnd } },
    }),
    db.room.findMany({
      where: { isActive: true, isBookable: true },
      include: {
        bookingRooms: {
          where: {
            isActive: true,
            startsAt: { lt: dayEnd },
            endsAt: { gt: dayStart },
            booking: activeBooking,
          },
          include: {
            booking: {
              select: { status: true, guestName: true, holdExpiresAt: true },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    db.booking.findMany({
      take: 7,
      orderBy: { createdAt: "desc" },
      include: {
        rooms: { include: { room: { select: { name: true } } } },
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    }),
    db.booking.findMany({
      where: {
        status: BookingStatus.HOLD,
        holdExpiresAt: {
          gt: now,
          lte: new Date(now.getTime() + 15 * 60 * 1000),
        },
      },
      take: 5,
      orderBy: { holdExpiresAt: "asc" },
      select: { id: true, code: true, guestName: true, holdExpiresAt: true },
    }),
    db.monitoringReport.count({
      where: { createdAt: { lt: dayStart }, verifiedAt: null },
    }),
  ]);

  const roomsWithStatus = rooms.map((room) => ({
    ...room,
    bookingRooms: room.bookingRooms.map((slot) => ({
      ...slot,
      booking: {
        ...slot.booking,
        status: getEffectiveBookingStatus(
          slot.booking.status,
          slot.booking.holdExpiresAt,
          now,
        ),
      },
    })),
  }));
  const busyRoomIds = new Set(
    roomsWithStatus
      .filter((room) =>
        room.bookingRooms.some(
          (item) => item.booking.status === BookingStatus.CONFIRMED,
        ),
      )
      .map((room) => room.id),
  );
  const occupancy = rooms.length
    ? Math.round((busyRoomIds.size / rooms.length) * 100)
    : 0;

  return {
    todayBookings,
    activeBookings,
    activeMembers,
    shifts,
    rooms: roomsWithStatus,
    recentBookings: recentBookings.map((booking) => ({
      ...booking,
      status: getEffectiveBookingStatus(
        booking.status,
        booking.holdExpiresAt,
        now,
      ),
    })),
    urgentHolds,
    overdueReports,
    occupancy,
  };
}

export async function getAdminBookings(
  status?: BookingStatus,
  from?: string,
  to?: string,
) {
  const startsAt: { gte?: Date; lt?: Date } = {};
  if (from) startsAt.gte = new Date(`${from}T00:00:00+07:00`);
  if (to) {
    const end = new Date(`${to}T00:00:00+07:00`);
    end.setDate(end.getDate() + 1);
    startsAt.lt = end;
  }
  const now = new Date();
  const statusFilter =
    status === BookingStatus.HOLD
      ? { status: BookingStatus.HOLD, holdExpiresAt: { gt: now } }
      : status === BookingStatus.EXPIRED
        ? {
            OR: [
              { status: BookingStatus.EXPIRED },
              { status: BookingStatus.HOLD, holdExpiresAt: { lte: now } },
            ],
          }
        : status
          ? { status }
          : {};
  const bookings = await db.booking.findMany({
    where: {
      ...statusFilter,
      ...(Object.keys(startsAt).length ? { startsAt } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      rooms: { include: { room: { select: { name: true } } } },
      addons: { include: { addon: { select: { name: true } } } },
      payments: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  return bookings.map((booking) => ({
    ...booking,
    status: getEffectiveBookingStatus(
      booking.status,
      booking.holdExpiresAt,
      now,
    ),
  }));
}

export async function getAdminRoomData() {
  const now = new Date();
  const rooms = await db.room.findMany({
    where: { isActive: true, isBookable: true },
    include: {
      bookingRooms: {
        where: {
          isActive: true,
          endsAt: { gt: now },
          booking: {
            OR: [
              { status: BookingStatus.CONFIRMED },
              { status: BookingStatus.HOLD, holdExpiresAt: { gt: now } },
            ],
          },
        },
        include: {
          booking: {
            select: {
              code: true,
              guestName: true,
              status: true,
              holdExpiresAt: true,
              startsAt: true,
              endsAt: true,
            },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });
  return rooms.map((room) => ({
    ...room,
    bookingRooms: room.bookingRooms.map((slot) => ({
      ...slot,
      booking: {
        ...slot.booking,
        status: getEffectiveBookingStatus(
          slot.booking.status,
          slot.booking.holdExpiresAt,
          now,
        ),
      },
    })),
  }));
}

export async function getAdminResources() {
  const [rooms, addons, workers, roomConfigurations] = await Promise.all([
    db.room.findMany({ orderBy: { name: "asc" } }),
    db.addon.findMany({ orderBy: { name: "asc" } }),
    db.user.findMany({
      where: { role: "WORKER" },
      select: { id: true, name: true, phone: true, isActive: true },
      orderBy: { name: "asc" },
    }),
    db.roomConfiguration.findMany({
      orderBy: { totalCapacity: "asc" },
      include: {
        items: {
          include: {
            room: { select: { id: true, name: true, slug: true } },
          },
        },
      },
    }),
  ]);
  return { rooms, addons, workers, roomConfigurations };
}

export async function getAdminShifts() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return db.workerShift.findMany({
    where: { startsAt: { gte: start, lt: end } },
    include: {
      worker: { select: { name: true } },
      room: { select: { name: true } },
      reports: { select: { id: true } },
    },
    orderBy: { startsAt: "asc" },
  });
}

export async function getAdminMonitoringReports() {
  return db.monitoringReport.findMany({
    take: 100,
    orderBy: { createdAt: "desc" },
    include: {
      worker: { select: { name: true } },
      room: { select: { name: true } },
      verifiedBy: { select: { name: true } },
    },
  });
}

export async function getAdminMembers() {
  return db.user.findMany({
    where: { role: "MEMBER" },
    take: 100,
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { bookings: true } },
      pointLedger: { select: { delta: true } },
    },
  });
}

export async function getAdminTransactions() {
  return db.payment.findMany({
    take: 100,
    orderBy: { createdAt: "desc" },
    include: {
      booking: { select: { code: true, guestName: true, guestPhone: true } },
    },
  });
}

export async function getAdminSales() {
  return db.sale.findMany({
    take: 100,
    orderBy: { createdAt: "desc" },
    include: { member: { select: { name: true } }, items: true },
  });
}

export async function getAdminReviews() {
  return db.review.findMany({
    take: 100,
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true } } },
  });
}

export async function getAdminVoucherRecommendations() {
  const [recommendations, segments, pending, saleItems] = await Promise.all([
    db.voucherRecommendation.findMany({
      take: 500,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true, phone: true } },
        sale: { select: { receiptNumber: true, total: true, createdAt: true } },
        reviewedBy: { select: { name: true } },
      },
    }),
    db.voucherRecommendation.groupBy({
      by: ["segmentLabel"],
      _count: { _all: true },
    }),
    db.voucherRecommendation.count({ where: { status: "PENDING" } }),
    db.saleItem.findMany({
      select: {
        itemName: true,
        quantity: true,
        menuItem: { select: { category: true } },
      },
    }),
  ]);
  return { recommendations, segments, pending, saleItems };
}

export async function getAdminAnalytics() {
  const now = new Date();
  const monthParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(monthParts.find((part) => part.type === "year")?.value);
  const month = Number(monthParts.find((part) => part.type === "month")?.value);
  const periodDate = new Date(Date.UTC(year, month - 2, 1));
  const period = `${periodDate.getUTCFullYear()}-${String(
    periodDate.getUTCMonth() + 1,
  ).padStart(2, "0")}`;
  const start = new Date(
    Date.UTC(periodDate.getUTCFullYear(), periodDate.getUTCMonth(), 1) -
      7 * 60 * 60 * 1000,
  );
  const end = new Date(
    Date.UTC(periodDate.getUTCFullYear(), periodDate.getUTCMonth() + 1, 1) -
      7 * 60 * 60 * 1000,
  );
  const [bookings, revenue, members, roomCount, recentBookings, summary] =
    await Promise.all([
      db.booking.count({ where: { createdAt: { gte: start, lt: end } } }),
      db.payment.aggregate({
        where: {
          status: PaymentStatus.PAID,
          createdAt: { gte: start, lt: end },
        },
        _sum: { amount: true },
      }),
      db.user.count({ where: { role: "MEMBER", isActive: true } }),
      db.room.count({ where: { isActive: true, isBookable: true } }),
      db.booking.findMany({
        where: { createdAt: { gte: start, lt: end } },
        take: 7,
        orderBy: { createdAt: "desc" },
        select: {
          createdAt: true,
          total: true,
          status: true,
          holdExpiresAt: true,
        },
      }),
      db.analyticsSummary.findUnique({ where: { month: period } }),
    ]);
  return {
    period,
    summary: summary?.summary ?? null,
    bookings,
    revenue: revenue._sum.amount ?? 0,
    members,
    roomCount,
    recentBookings: recentBookings.map((booking) => ({
      ...booking,
      status: getEffectiveBookingStatus(
        booking.status,
        booking.holdExpiresAt,
        now,
      ),
    })),
  };
}

export async function getAdminSettings() {
  return db.systemSetting.findMany({ orderBy: { key: "asc" } });
}

export async function getAdminPosCatalog() {
  const [menuItems, multiplierSetting] = await Promise.all([
    db.menuItem.findMany({
      where: { isAvailable: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    db.systemSetting.findUnique({ where: { key: "points_multiplier_idr" } }),
  ]);
  const pointsMultiplier = Number(multiplierSetting?.value ?? 10000) || 10000;
  return { menuItems, pointsMultiplier };
}

export async function getAdminBookingDetail(id: string) {
  return db.booking.findUnique({
    where: { id },
    include: {
      rooms: { include: { room: true } },
      addons: { include: { addon: true } },
      payments: { orderBy: { createdAt: "desc" } },
      events: { orderBy: { createdAt: "desc" } },
    },
  });
}
