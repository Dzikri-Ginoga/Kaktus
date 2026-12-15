import {
  BookingStatus,
  PaymentStatus,
  Prisma,
  Role,
  ValidationStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getJakartaDayBounds } from "@/lib/time";
import { getPointsMultiplierIdr } from "@/lib/system-settings";
import {
  getEffectiveBookingStatus,
  expireBookingIfDue,
} from "@/features/booking/services/hold-expiry";

export async function getAdminDashboardData() {
  const now = new Date();
  const { start: dayStart, end: dayEnd } = getJakartaDayBounds(now, 1);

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
    recentBookings: recentBookings.map((booking) => {
      const hasPaid =
        booking.paidTotal > 0 ||
        booking.payments.some((p) => p.status === "PAID");
      return {
        ...booking,
        hasPaid,
        status: getEffectiveBookingStatus(
          booking.status,
          booking.holdExpiresAt,
          now,
          hasPaid,
        ),
      };
    }),
    urgentHolds,
    overdueReports,
    occupancy,
  };
}

const DEFAULT_PAGE_SIZE = 20;

export async function getAdminBookings(
  status?: BookingStatus,
  from?: string,
  to?: string,
  codeQuery?: string,
  page: number = 1,
  pageSize: number = DEFAULT_PAGE_SIZE,
) {
  const safePage = Math.max(1, page);
  const startsAt: { gte?: Date; lt?: Date } = {};
  if (from) startsAt.gte = new Date(`${from}T00:00:00+07:00`);
  if (to) {
    const end = new Date(`${to}T00:00:00+07:00`);
    end.setDate(end.getDate() + 1);
    startsAt.lt = end;
  }
  const now = new Date();
  const normalizedCode = codeQuery?.replace(/\s+/g, "").trim();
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
  const where = {
    ...statusFilter,
    ...(Object.keys(startsAt).length ? { startsAt } : {}),
    ...(normalizedCode
      ? {
          code: {
            contains: normalizedCode,
            mode: "insensitive" as const,
          },
        }
      : {}),
  };

  const [bookings, totalCount] = await Promise.all([
    db.booking.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (safePage - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        code: true,
        guestName: true,
        guestPhone: true,
        startsAt: true,
        endsAt: true,
        status: true,
        holdExpiresAt: true,
        total: true,
        paidTotal: true,
        rooms: { select: { room: { select: { name: true, slug: true } } } },
        payments: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { invoiceNumber: true, status: true },
        },
      },
    }),
    db.booking.count({ where }),
  ]);

  return {
    items: bookings.map((booking) => {
      const hasPaid =
        booking.paidTotal > 0 ||
        booking.payments.some((p) => p.status === "PAID");
      return {
        ...booking,
        hasPaid,
        status: getEffectiveBookingStatus(
          booking.status,
          booking.holdExpiresAt,
          now,
          hasPaid,
        ),
      };
    }),
    totalCount,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

export async function getAdminBookingDetail(id: string) {
  const existing = await db.booking.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!existing) return null;
  if (existing.status === BookingStatus.HOLD) {
    await expireBookingIfDue(existing.id);
  }

  return db.booking.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, phone: true, email: true } },
      rooms: { include: { room: true } },
      addons: { include: { addon: true } },
      fnbItems: {
        include: { fnbPackage: true },
        orderBy: { createdAt: "asc" },
      },
      payments: { orderBy: { createdAt: "desc" } },
      events: { orderBy: { createdAt: "desc" } },
      redemption: { include: { tier: true } },
    },
  });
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
  const [rooms, addons, fnbPackages, menuItems, workers, roomConfigurations] =
    await Promise.all([
      db.room.findMany({ orderBy: { name: "asc" } }),
      db.addon.findMany({ orderBy: { name: "asc" } }),
      db.fnbPackage.findMany({
        where: { isActive: true },
        orderBy: { pricePerPerson: "asc" },
      }),
      db.menuItem.findMany({
        where: { isAvailable: true },
        orderBy: [{ category: "asc" }, { name: "asc" }],
        select: { id: true, name: true, price: true, category: true },
      }),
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
  return {
    rooms,
    addons,
    fnbPackages,
    menuItems,
    workers,
    roomConfigurations,
  };
}

export async function getAdminShiftResources() {
  const [rooms, workers] = await Promise.all([
    db.room.findMany({
      where: { isActive: true },
      select: { id: true, name: true, isActive: true },
      orderBy: { name: "asc" },
    }),
    db.user.findMany({
      where: { role: "WORKER" },
      select: { id: true, name: true, phone: true, isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { rooms, workers };
}

export async function getAdminShifts(
  page: number = 1,
  pageSize: number = DEFAULT_PAGE_SIZE,
) {
  const safePage = Math.max(1, page);
  const { start, end } = getJakartaDayBounds(new Date(), 30);
  const where = { startsAt: { gte: start, lt: end } };

  const [items, totalCount] = await Promise.all([
    db.workerShift.findMany({
      where,
      skip: (safePage - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        workerId: true,
        roomId: true,
        shiftName: true,
        startsAt: true,
        endsAt: true,
        notes: true,
        worker: { select: { name: true } },
        room: { select: { name: true } },
        _count: { select: { reports: true } },
      },
      orderBy: { startsAt: "asc" },
    }),
    db.workerShift.count({ where }),
  ]);

  return {
    items,
    totalCount,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

export async function getAdminShiftCountsByDate(
  month?: string,
): Promise<Record<string, number>> {
  const isValidMonth =
    typeof month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  let rangeStart: Date;
  let rangeEnd: Date;

  if (isValidMonth) {
    const [year, monthNum] = month.split("-").map(Number);
    rangeStart = new Date(Date.UTC(year, monthNum - 1, 1) - 7 * 60 * 60 * 1000);
    rangeEnd = new Date(Date.UTC(year, monthNum, 1) - 7 * 60 * 60 * 1000);
  } else {
    const jakartaNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const jYear = jakartaNow.getUTCFullYear();
    const jMonth = jakartaNow.getUTCMonth();
    rangeStart = new Date(Date.UTC(jYear, jMonth - 1, 1) - 7 * 60 * 60 * 1000);
    rangeEnd = new Date(Date.UTC(jYear, jMonth + 3, 1) - 7 * 60 * 60 * 1000);
  }

  const shifts = await db.workerShift.findMany({
    where: { startsAt: { gte: rangeStart, lt: rangeEnd } },
    select: { startsAt: true },
  });

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const counts: Record<string, number> = {};
  for (const shift of shifts) {
    const key = formatter.format(shift.startsAt);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

const VALIDATION_STATUS_VALUES = new Set<string>([
  "VALID",
  "TANPA_JADWAL",
  "BUKAN_PETUGAS",
  "DI_LUAR_JAM",
  "MERAGUKAN",
]);

export async function getAdminMonitoringReports(
  month?: string,
  statusFilter?: string,
  page: number = 1,
  pageSize: number = 20,
) {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(1, pageSize));
  const isValidMonth =
    typeof month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month);

  let createdAtFilter: { gte: Date; lt: Date } | undefined;
  if (isValidMonth) {
    const [year, monthNum] = month.split("-").map(Number);
    createdAtFilter = {
      gte: new Date(Date.UTC(year, monthNum - 1, 1) - 7 * 60 * 60 * 1000),
      lt: new Date(Date.UTC(year, monthNum, 1) - 7 * 60 * 60 * 1000),
    };
  }

  const where: Prisma.MonitoringReportWhereInput = { parentReportId: null };
  if (createdAtFilter) {
    where.createdAt = createdAtFilter;
  }
  if (statusFilter === "UNVERIFIED") {
    where.verifiedAt = null;
  } else if (statusFilter === "VERIFIED") {
    where.verifiedAt = { not: null };
  } else if (
    statusFilter === "IN_PROGRESS" ||
    statusFilter === "FINALIZED_CLEAN" ||
    statusFilter === "ESCALATED" ||
    statusFilter === "LEGACY_CLOSED"
  ) {
    where.chainStatus = statusFilter;
  } else if (statusFilter && VALIDATION_STATUS_VALUES.has(statusFilter)) {
    where.validationStatus = statusFilter as ValidationStatus;
  }

  const [chains, total] = await Promise.all([
    db.monitoringReport.findMany({
      where,
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: {
        worker: { select: { name: true } },
        room: { select: { name: true } },
        verifiedBy: { select: { name: true } },
        retryAttempts: {
          orderBy: { attemptNumber: "asc" },
          include: {
            worker: { select: { name: true } },
          },
        },
      },
    }),
    db.monitoringReport.count({ where }),
  ]);

  return {
    chains,
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages: Math.ceil(total / safePageSize),
  };
}

export async function getMonitoringChainDetails(chainId: string) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.ADMIN) {
    throw new Error("Akses admin diperlukan.");
  }

  const requested = await db.monitoringReport.findUnique({
    where: { id: chainId },
    select: { id: true, parentReportId: true },
  });
  if (!requested) return null;
  const rootId = requested.parentReportId ?? requested.id;
  return db.monitoringReport.findUnique({
    where: { id: rootId },
    include: {
      worker: { select: { id: true, name: true } },
      room: { select: { id: true, name: true } },
      retryAttempts: {
        orderBy: { attemptNumber: "asc" },
        include: {
          worker: { select: { id: true, name: true } },
          room: { select: { id: true, name: true } },
        },
      },
    },
  });
}

export async function getAdminMembers(
  page: number = 1,
  pageSize: number = DEFAULT_PAGE_SIZE,
  search?: string,
) {
  const safePage = Math.max(1, page);
  const query = search?.trim();
  const where: Prisma.UserWhereInput = {
    role: Role.MEMBER,
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { phone: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [members, totalCount] = await Promise.all([
    db.user.findMany({
      where,
      skip: (safePage - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        isActive: true,
        _count: { select: { bookings: true } },
      },
    }),
    db.user.count({ where }),
  ]);

  const userIds = members.map((m) => m.id);
  const ledgerSums =
    userIds.length > 0
      ? await db.pointLedger.groupBy({
          by: ["userId"],
          where: { userId: { in: userIds } },
          _sum: { delta: true },
        })
      : [];
  const pointsMap = new Map(
    ledgerSums.map((row) => [row.userId, row._sum.delta ?? 0]),
  );

  return {
    items: members.map((m) => ({
      ...m,
      pointBalance: pointsMap.get(m.id) ?? 0,
    })),
    totalCount,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

export async function getAdminTransactions(
  page: number = 1,
  pageSize: number = DEFAULT_PAGE_SIZE,
) {
  const safePage = Math.max(1, page);
  const [items, totalCount] = await Promise.all([
    db.payment.findMany({
      skip: (safePage - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        invoiceNumber: true,
        amount: true,
        method: true,
        status: true,
        isReversal: true,
        reversedPaymentId: true,
        note: true,
        createdAt: true,
        booking: {
          select: { id: true, code: true, guestName: true, guestPhone: true },
        },
      },
    }),
    db.payment.count(),
  ]);
  return {
    items,
    totalCount,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

export async function getAdminSales(
  page: number = 1,
  pageSize: number = DEFAULT_PAGE_SIZE,
) {
  const safePage = Math.max(1, page);
  const [items, totalCount] = await Promise.all([
    db.sale.findMany({
      skip: (safePage - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        receiptNumber: true,
        memberId: true,
        customerName: true,
        customerPhone: true,
        total: true,
        paymentMethod: true,
        voidedAt: true,
        voidReason: true,
        createdAt: true,
        member: { select: { name: true } },
        items: { select: { itemName: true, quantity: true } },
      },
    }),
    db.sale.count(),
  ]);
  return {
    items,
    totalCount,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

export async function getAdminReviews(filter?: "all" | "published" | "hidden") {
  const where: Prisma.ReviewWhereInput =
    filter === "published"
      ? { isPublished: true }
      : filter === "hidden"
        ? { isPublished: false }
        : {};
  return db.review.findMany({
    where,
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

export async function getAdminAnalytics(requestedPeriod?: string) {
  const now = new Date();
  const monthParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const currentYear = Number(
    monthParts.find((part) => part.type === "year")?.value,
  );
  const currentMonth = Number(
    monthParts.find((part) => part.type === "month")?.value,
  );
  const currentPeriod = `${currentYear}-${String(currentMonth).padStart(
    2,
    "0",
  )}`;

  const monthLabelFormatter = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const availableMonths = Array.from({ length: 12 }, (_, idx) => {
    const d = new Date(Date.UTC(currentYear, currentMonth - 1 - idx, 1));
    const value = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(
      2,
      "0",
    )}`;
    return { value, label: monthLabelFormatter.format(d) };
  });

  const isValidRequested =
    typeof requestedPeriod === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedPeriod) &&
    requestedPeriod <= currentPeriod;

  const period = isValidRequested ? requestedPeriod : currentPeriod;
  const [periodYear, periodMonth] = period.split("-").map(Number);

  if (!availableMonths.some((item) => item.value === period)) {
    availableMonths.push({
      value: period,
      label: monthLabelFormatter.format(
        new Date(Date.UTC(periodYear, periodMonth - 1, 1)),
      ),
    });
  }

  const periodLabel =
    availableMonths.find((item) => item.value === period)?.label ?? period;

  const start = new Date(
    Date.UTC(periodYear, periodMonth - 1, 1) - 7 * 60 * 60 * 1000,
  );
  const end = new Date(
    Date.UTC(periodYear, periodMonth, 1) - 7 * 60 * 60 * 1000,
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
          id: true,
          code: true,
          guestName: true,
          createdAt: true,
          total: true,
          paidTotal: true,
          status: true,
          holdExpiresAt: true,
          payments: { select: { status: true } },
        },
      }),
      db.analyticsSummary.findUnique({ where: { month: period } }),
    ]);
  return {
    period,
    periodLabel,
    currentPeriod,
    availableMonths,
    summary: summary?.summary ?? null,
    summaryUpdatedAt: summary?.updatedAt ?? null,
    bookings,
    revenue: revenue._sum.amount ?? 0,
    members,
    roomCount,
    recentBookings: recentBookings.map((booking) => {
      const hasPaid =
        booking.paidTotal > 0 ||
        booking.payments.some((p) => p.status === "PAID");
      return {
        ...booking,
        hasPaid,
        status: getEffectiveBookingStatus(
          booking.status,
          booking.holdExpiresAt,
          now,
          hasPaid,
        ),
      };
    }),
  };
}

export async function getAdminSettings() {
  return db.systemSetting.findMany({
    where: {
      key: { notIn: [...WORKER_SETTING_KEYS] },
    },
    orderBy: { key: "asc" },
  });
}

export async function getAdminWorkers() {
  return db.user.findMany({
    where: { role: "WORKER" },
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      isActive: true,
      createdAt: true,
      _count: {
        select: {
          shifts: true,
          reports: true,
        },
      },
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
}

export type AdminWorkerRow = Awaited<
  ReturnType<typeof getAdminWorkers>
>[number];

export type WorkerFeatureSettings = {
  allowManualToken: boolean;
  cameraOnly: boolean;
  geofenceEnabled: boolean;
  cafeLatitude: number | null;
  cafeLongitude: number | null;
  geofenceRadiusMeters: number;
};

const WORKER_SETTING_KEYS = [
  "worker_allow_manual_token",
  "worker_camera_only",
  "worker_geofence_enabled",
  "cafe_latitude",
  "cafe_longitude",
  "cafe_geofence_radius_meters",
] as const;

export async function getWorkerFeatureSettings(): Promise<WorkerFeatureSettings> {
  const rows = await db.systemSetting.findMany({
    where: { key: { in: [...WORKER_SETTING_KEYS] } },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const rawLat = map.get("cafe_latitude");
  const rawLng = map.get("cafe_longitude");
  const parsedLat =
    rawLat !== undefined && rawLat !== "" ? Number(rawLat) : null;
  const parsedLng =
    rawLng !== undefined && rawLng !== "" ? Number(rawLng) : null;
  const parsedRadius = Number(map.get("cafe_geofence_radius_meters") ?? "100");

  return {
    allowManualToken: map.get("worker_allow_manual_token") !== "false",
    cameraOnly: map.get("worker_camera_only") === "true",
    geofenceEnabled: map.get("worker_geofence_enabled") === "true",
    cafeLatitude:
      parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null,
    cafeLongitude:
      parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null,
    geofenceRadiusMeters:
      Number.isFinite(parsedRadius) &&
      parsedRadius >= 20 &&
      parsedRadius <= 5000
        ? Math.round(parsedRadius)
        : 100,
  };
}

export async function getAdminPosCatalog() {
  const [menuItems, pointsMultiplier] = await Promise.all([
    db.menuItem.findMany({
      where: { isAvailable: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        category: true,
        price: true,
      },
    }),
    getPointsMultiplierIdr(),
  ]);
  return { menuItems, pointsMultiplier };
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_NAMES_WIB = [
  "Min",
  "Sen",
  "Sel",
  "Rab",
  "Kam",
  "Jum",
  "Sab",
] as const;
const DAY_ORDER_MON_FIRST = [1, 2, 3, 4, 5, 6, 0] as const;
const ALL_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.HOLD,
  BookingStatus.CONFIRMED,
  BookingStatus.COMPLETED,
  BookingStatus.CANCELLED,
  BookingStatus.EXPIRED,
];
const ACTIVE_BOOKING_STATUSES = new Set<BookingStatus>([
  BookingStatus.HOLD,
  BookingStatus.CONFIRMED,
  BookingStatus.COMPLETED,
]);

const STATUS_LABELS: Record<BookingStatus, string> = {
  HOLD: "Menunggu Bayar",
  CONFIRMED: "Terkonfirmasi",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
  EXPIRED: "Kedaluwarsa",
};

export type BookingPatternsData = {
  rangeDays: number;
  generatedAt: string;
  totalBookings: number;
  activeBookings: number;
  cancelRate: number;
  expireRate: number;
  avgDurationHours: number;
  peakHourLabel: string;
  quietHourLabel: string;
  peakDayLabel: string;
  hourlyPattern: Array<{
    hour: string;
    weekday: number;
    weekend: number;
    active: number;
    total: number;
  }>;
  weekdayPattern: Array<{
    day: string;
    total: number;
    active: number;
  }>;
  durationByPackage: Array<{
    duration: string;
    VENUE_ONLY: number;
    FNB_INCLUSIVE: number;
    MEETING_PLUS: number;
    CUSTOM: number;
    total: number;
  }>;
  topRooms: Array<{
    slug: string;
    name: string;
    total: number;
    active: number;
  }>;
  statusDistribution: Array<{
    status: BookingStatus;
    label: string;
    count: number;
    percentage: number;
  }>;
};

/**
 * Aggregates live booking patterns (EDA 02) anchored to Asia/Jakarta (WIB).
 * Pass rangeDays = 0 to include all historical bookings.
 */
export async function getAdminBookingPatterns(
  rangeDays = 30,
): Promise<BookingPatternsData> {
  const now = new Date();
  const since =
    rangeDays > 0
      ? new Date(now.getTime() - rangeDays * 24 * 60 * 60 * 1000)
      : undefined;

  const bookings = await db.booking.findMany({
    where: since ? { startsAt: { gte: since } } : undefined,
    select: {
      startsAt: true,
      endsAt: true,
      status: true,
      holdExpiresAt: true,
      package: { select: { type: true } },
      rooms: {
        select: {
          room: { select: { slug: true, name: true } },
        },
      },
    },
  });

  const hourMap = new Map<
    number,
    { weekday: number; weekend: number; active: number; total: number }
  >();
  for (let h = 8; h <= 22; h++) {
    hourMap.set(h, { weekday: 0, weekend: 0, active: 0, total: 0 });
  }

  const dayMap = new Map<number, { total: number; active: number }>();
  for (const d of DAY_ORDER_MON_FIRST) {
    dayMap.set(d, { total: 0, active: 0 });
  }

  const durationMap = new Map<
    number,
    {
      VENUE_ONLY: number;
      FNB_INCLUSIVE: number;
      MEETING_PLUS: number;
      CUSTOM: number;
      total: number;
    }
  >();

  const roomMap = new Map<
    string,
    { slug: string; name: string; total: number; active: number }
  >();

  const statusMap = new Map<BookingStatus, number>();
  for (const s of ALL_BOOKING_STATUSES) {
    statusMap.set(s, 0);
  }

  let totalDurationHours = 0;
  let activeBookings = 0;

  for (const b of bookings) {
    const effectiveStatus = getEffectiveBookingStatus(
      b.status,
      b.holdExpiresAt,
      now,
    );
    const isActive = ACTIVE_BOOKING_STATUSES.has(effectiveStatus);
    if (isActive) activeBookings += 1;

    statusMap.set(effectiveStatus, (statusMap.get(effectiveStatus) ?? 0) + 1);

    const wibStart = new Date(b.startsAt.getTime() + WIB_OFFSET_MS);
    const hour = wibStart.getUTCHours();
    const dayOfWeek = wibStart.getUTCDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    const hourEntry = hourMap.get(hour) ?? {
      weekday: 0,
      weekend: 0,
      active: 0,
      total: 0,
    };
    hourEntry.total += 1;
    if (isWeekend) hourEntry.weekend += 1;
    else hourEntry.weekday += 1;
    if (isActive) hourEntry.active += 1;
    hourMap.set(hour, hourEntry);

    const dayEntry = dayMap.get(dayOfWeek) ?? { total: 0, active: 0 };
    dayEntry.total += 1;
    if (isActive) dayEntry.active += 1;
    dayMap.set(dayOfWeek, dayEntry);

    const rawDurationHours = Math.max(
      0.5,
      Math.round(
        ((b.endsAt.getTime() - b.startsAt.getTime()) / (60 * 60 * 1000)) * 2,
      ) / 2,
    );
    totalDurationHours += rawDurationHours;

    const durEntry = durationMap.get(rawDurationHours) ?? {
      VENUE_ONLY: 0,
      FNB_INCLUSIVE: 0,
      MEETING_PLUS: 0,
      CUSTOM: 0,
      total: 0,
    };
    const pkgKey = b.package?.type ?? "CUSTOM";
    durEntry[pkgKey] += 1;
    durEntry.total += 1;
    durationMap.set(rawDurationHours, durEntry);

    for (const br of b.rooms) {
      const existing = roomMap.get(br.room.slug) ?? {
        slug: br.room.slug,
        name: br.room.name,
        total: 0,
        active: 0,
      };
      existing.total += 1;
      if (isActive) existing.active += 1;
      roomMap.set(br.room.slug, existing);
    }
  }

  const totalBookings = bookings.length;
  const cancelledCount = statusMap.get(BookingStatus.CANCELLED) ?? 0;
  const expiredCount = statusMap.get(BookingStatus.EXPIRED) ?? 0;

  const hourlyPattern = Array.from(hourMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hour, stats]) => ({
      hour: `${String(hour).padStart(2, "0")}:00`,
      ...stats,
    }));

  const peakHour = hourlyPattern.reduce(
    (best, cur) => (cur.total > best.total ? cur : best),
    { hour: "-", total: 0, weekday: 0, weekend: 0, active: 0 },
  );

  const nonZeroHours = hourlyPattern.filter((h) => h.total > 0);
  const quietHour = nonZeroHours.reduce(
    (low, cur) => (cur.total < low.total ? cur : low),
    nonZeroHours[0] ?? {
      hour: "-",
      total: 0,
      weekday: 0,
      weekend: 0,
      active: 0,
    },
  );

  const weekdayPattern = DAY_ORDER_MON_FIRST.map((dayIdx) => {
    const stats = dayMap.get(dayIdx) ?? { total: 0, active: 0 };
    return {
      day: DAY_NAMES_WIB[dayIdx],
      ...stats,
    };
  });

  const peakDay = weekdayPattern.reduce(
    (best, cur) => (cur.total > best.total ? cur : best),
    { day: "-", total: 0, active: 0 },
  );

  const durationByPackage = Array.from(durationMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hours, counts]) => ({
      duration: Number.isInteger(hours)
        ? `${hours} Jam`
        : `${hours.toFixed(1)} Jam`,
      ...counts,
    }));

  const topRooms = Array.from(roomMap.values())
    .sort((a, b) => b.total - a.total || b.active - a.active)
    .slice(0, 8);

  const statusDistribution = ALL_BOOKING_STATUSES.map((status) => {
    const count = statusMap.get(status) ?? 0;
    return {
      status,
      label: STATUS_LABELS[status],
      count,
      percentage:
        totalBookings > 0 ? Math.round((count / totalBookings) * 1000) / 10 : 0,
    };
  });

  return {
    rangeDays,
    generatedAt: now.toISOString(),
    totalBookings,
    activeBookings,
    cancelRate:
      totalBookings > 0
        ? Math.round((cancelledCount / totalBookings) * 1000) / 10
        : 0,
    expireRate:
      totalBookings > 0
        ? Math.round((expiredCount / totalBookings) * 1000) / 10
        : 0,
    avgDurationHours:
      totalBookings > 0
        ? Math.round((totalDurationHours / totalBookings) * 10) / 10
        : 0,
    peakHourLabel: peakHour.total > 0 ? `${peakHour.hour} WIB` : "-",
    quietHourLabel: quietHour.total > 0 ? `${quietHour.hour} WIB` : "-",
    peakDayLabel: peakDay.total > 0 ? peakDay.day : "-",
    hourlyPattern,
    weekdayPattern,
    durationByPackage,
    topRooms,
    statusDistribution,
  };
}

export { getAdminFnbPatterns, type FnbPatternsData } from "./fnb-patterns";

import type { WorkerPerformanceSummary } from "../services/worker-performance-eda";
import {
  getCurrentWibPeriod,
  getMonthSnapshotKey,
  refreshWorkerPerformanceForMonth,
  WORKER_PERFORMANCE_SNAPSHOT_KEY,
} from "../services/worker-performance-cron";

export interface WorkerPerformanceSnapshotView {
  summary: WorkerPerformanceSummary | null;
  computedAtIso: string | null;
  lastAttemptAtIso: string | null;
  lastStatus: "OK" | "FAILED" | "EMPTY";
  lastError: string | null;
}

export async function getWorkerPerformanceSnapshot(
  requestedPeriod?: string,
): Promise<WorkerPerformanceSnapshotView> {
  const isMonthMode =
    typeof requestedPeriod === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedPeriod);
  const key = isMonthMode
    ? getMonthSnapshotKey(requestedPeriod)
    : WORKER_PERFORMANCE_SNAPSHOT_KEY;

  let row = await db.workerPerformanceSnapshot.findUnique({
    where: { key },
    select: {
      dataJson: true,
      computedAt: true,
      lastAttemptAt: true,
      lastStatus: true,
      lastError: true,
    },
  });

  // Fallback on-demand untuk mode bulanan: jika snapshot bulan belum ada, atau bulan berjalan
  // sudah lewat >1 jam sejak pembaruan terakhir, hitung & simpan langsung.
  if (isMonthMode) {
    const currentPeriod = getCurrentWibPeriod();
    const isStaleCurrentMonth =
      requestedPeriod === currentPeriod &&
      (!row?.computedAt ||
        Date.now() - row.computedAt.getTime() > 60 * 60 * 1000);

    if (!row || !row.dataJson || isStaleCurrentMonth) {
      await refreshWorkerPerformanceForMonth(requestedPeriod);
      row = await db.workerPerformanceSnapshot.findUnique({
        where: { key },
        select: {
          dataJson: true,
          computedAt: true,
          lastAttemptAt: true,
          lastStatus: true,
          lastError: true,
        },
      });
    }
  }

  if (!row) {
    return {
      summary: null,
      computedAtIso: null,
      lastAttemptAtIso: null,
      lastStatus: "EMPTY",
      lastError: null,
    };
  }

  const summary =
    row.dataJson && typeof row.dataJson === "object"
      ? (row.dataJson as unknown as WorkerPerformanceSummary)
      : null;

  return {
    summary,
    computedAtIso: row.computedAt ? row.computedAt.toISOString() : null,
    lastAttemptAtIso: row.lastAttemptAt
      ? row.lastAttemptAt.toISOString()
      : null,
    lastStatus:
      row.lastStatus === "FAILED" ? "FAILED" : summary ? "OK" : "EMPTY",
    lastError: row.lastError ?? null,
  };
}
