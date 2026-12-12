import test from "node:test";
import assert from "node:assert/strict";
import { BookingStatus, PaymentStatus, Role } from "@prisma/client";
import { hash } from "bcryptjs";
import { validateRoomCombination } from "../src/lib/room-rules";
import { calculateBookingTotals } from "../src/lib/booking-pricing";
import {
  canModifyOrRefundConfirmedBooking,
  getHMinusOneDeadline,
  getPaymentBalanceStatus,
  PAYMENT_METHODS,
} from "../src/lib/booking-policy";
import {
  buildCustomerBookingWhatsAppMessage,
  createAdminToCustomerWhatsAppLink,
  createBookingWhatsAppLink,
} from "../src/lib/whatsapp";
import { isOverlapError } from "../src/lib/prisma-errors";
import { db } from "../src/lib/db";
import {
  expireBookingIfDue,
  getEffectiveBookingStatus,
  releaseExpiredHoldsForSlot,
} from "../src/features/booking/services/hold-expiry";
import {
  refundBookingService,
  updateBookingStatusService,
} from "../src/features/admin/services/booking-status-service";
import {
  authenticateWithRole,
  GENERIC_LOGIN_ERROR,
} from "../src/features/auth/services/login-service";

test("kombinasi ruangan: GKR berdiri sendiri dan R1+R3 tanpa R2 ditolak", () => {
  // Valid
  assert.equal(validateRoomCombination(["gkr"]).valid, true);
  assert.equal(validateRoomCombination(["saguaro"]).valid, true);
  assert.equal(validateRoomCombination(["parodia"]).valid, true);
  assert.equal(validateRoomCombination(["opuntia"]).valid, true);
  assert.equal(validateRoomCombination(["saguaro", "parodia"]).valid, true);
  assert.equal(validateRoomCombination(["parodia", "opuntia"]).valid, true);
  assert.equal(
    validateRoomCombination(["saguaro", "parodia", "opuntia"]).valid,
    true,
  );

  // Invalid
  assert.equal(validateRoomCombination([]).valid, false);
  assert.equal(validateRoomCombination(["gkr", "saguaro"]).valid, false);
  assert.equal(
    validateRoomCombination(["gkr", "parodia", "opuntia"]).valid,
    false,
  );
  assert.equal(validateRoomCombination(["saguaro", "opuntia"]).valid, false);
});

test("hitungan total: service 5% dan 10% hanya dihitung dari subtotal F&B", () => {
  const fnbItems = [
    { unitPrice: 60_000, quantity: 5 }, // Paket DB: 300.000
    { unitPrice: 25_000, quantity: 2 }, // Item manual: 50.000 -> F&B = 350.000
  ];

  // Mode NONE (0%)
  const none = calculateBookingTotals({
    roomSubtotal: 200_000,
    addonSubtotal: 100_000,
    fnbItems,
    fnbServiceMode: "NONE",
    discount: 50_000,
  });
  assert.equal(none.fnbSubtotal, 350_000);
  assert.equal(none.serviceCharge, 0);
  assert.equal(none.total, 600_000);

  // Mode QR_TABLE (5% dari 350.000 = 17.500)
  const qr = calculateBookingTotals({
    roomSubtotal: 200_000,
    addonSubtotal: 100_000,
    fnbItems,
    fnbServiceMode: "QR_TABLE",
    discount: 0,
  });
  assert.equal(qr.serviceCharge, 17_500);
  assert.equal(qr.total, 667_500);

  // Mode FULL_SERVICE (10% dari 350.000 = 35.000)
  const full = calculateBookingTotals({
    roomSubtotal: 200_000,
    addonSubtotal: 100_000,
    fnbItems,
    fnbServiceMode: "FULL_SERVICE",
    discount: 25_000,
  });
  assert.equal(full.serviceCharge, 35_000);
  assert.equal(full.total, 660_000);

  // Voucher lebih besar dari total tidak membuat total negatif
  const capped = calculateBookingTotals({
    roomSubtotal: 100_000,
    addonSubtotal: 0,
    fnbItems: [],
    fnbServiceMode: "NONE",
    discount: 500_000,
  });
  assert.equal(capped.discount, 100_000);
  assert.equal(capped.total, 0);
});

test("batas H-1 WIB (23:59 WIB sehari sebelum pemakaian) dan status kurang/lebih bayar", () => {
  const startsAt = new Date("2026-12-20T10:00:00+07:00");
  const deadline = getHMinusOneDeadline(startsAt);
  assert.equal(
    deadline.getTime(),
    new Date("2026-12-19T23:59:59.999+07:00").getTime(),
  );

  const beforeDeadline = canModifyOrRefundConfirmedBooking(
    startsAt,
    new Date("2026-12-19T23:59:00+07:00"),
  );
  assert.equal(beforeDeadline.allowed, true);

  const afterDeadline = canModifyOrRefundConfirmedBooking(
    startsAt,
    new Date("2026-12-20T00:00:00+07:00"),
  );
  assert.equal(afterDeadline.allowed, false);

  assert.deepEqual(getPaymentBalanceStatus(500_000, 500_000), {
    status: "SETTLED",
    underpaidAmount: 0,
    overpaidAmount: 0,
    isFullyPaid: true,
  });
  assert.deepEqual(getPaymentBalanceStatus(600_000, 500_000), {
    status: "UNDERPAID",
    underpaidAmount: 100_000,
    overpaidAmount: 0,
    isFullyPaid: false,
  });
  assert.deepEqual(getPaymentBalanceStatus(450_000, 500_000), {
    status: "OVERPAID",
    underpaidAmount: 0,
    overpaidAmount: 50_000,
    isFullyPaid: true,
  });
});

test("WhatsApp link: menyertakan add-on, UTF-8 encodeURIComponent, dan bebas karakter rusak", () => {
  const payload = {
    bookingCode: "BK-TEST1",
    invoiceNumber: "INV-202612-0001",
    guestName: "Budi Santoso",
    guestPhone: "081234567890",
    roomNames: ["Saguaro Room (R1 L2)", "Parodia Room (R2 L2)"],
    startsAt: new Date("2026-12-25T10:00:00+07:00"),
    endsAt: new Date("2026-12-25T12:00:00+07:00"),
    addons: [{ name: "Whiteboard", quantity: 1 }],
    totalAmount: 225_000,
  };

  const msg = buildCustomerBookingWhatsAppMessage(payload);
  assert.equal(msg.includes("\uFFFD"), false);
  assert.match(msg, /BK-TEST1/);
  assert.match(msg, /INV-202612-0001/);
  assert.match(msg, /Whiteboard \(x1\)/);

  const customerUrl = createBookingWhatsAppLink(payload, "6287703637788");
  assert.ok(customerUrl.startsWith("https://wa.me/6287703637788?text="));

  const adminUrl = createAdminToCustomerWhatsAppLink(payload);
  assert.ok(adminUrl.startsWith("https://wa.me/6281234567890?text="));
});

test("DB: hold kedaluwarsa melepas slot ruangan & cegah double booking dari request bersamaan", async (t) => {
  const rooms = await db.room.findMany({
    where: { slug: { in: ["saguaro", "parodia"] }, isActive: true },
  });
  if (rooms.length < 2) {
    t.skip("Room seed belum tersedia di database");
    return;
  }

  const r1 = rooms.find((r) => r.slug === "saguaro")!;
  const r2 = rooms.find((r) => r.slug === "parodia")!;
  const createdBookingIds: string[] = [];

  try {
    // 1. Uji HOLD kedaluwarsa -> slot dilepas
    const expiredStartsAt = new Date("2027-06-15T09:00:00+07:00");
    const expiredEndsAt = new Date("2027-06-15T11:00:00+07:00");
    const expiredBooking = await db.booking.create({
      data: {
        code: `BK-EXP-${Date.now()}`,
        guestName: "Test Expired Hold",
        guestPhone: "081200009991",
        startsAt: expiredStartsAt,
        endsAt: expiredEndsAt,
        status: BookingStatus.HOLD,
        holdExpiresAt: new Date(Date.now() - 60_000),
        roomSubtotal: 100_000,
        total: 100_000,
        rooms: {
          create: {
            roomId: r1.id,
            startsAt: expiredStartsAt,
            endsAt: expiredEndsAt,
            isActive: true,
          },
        },
      },
    });
    createdBookingIds.push(expiredBooking.id);

    await db.$transaction(async (tx) => {
      await releaseExpiredHoldsForSlot(
        tx,
        [r1.id],
        expiredStartsAt,
        expiredEndsAt,
      );
    });

    const afterRelease = await db.booking.findUnique({
      where: { id: expiredBooking.id },
      include: { rooms: true },
    });
    assert.equal(afterRelease?.status, BookingStatus.EXPIRED);
    assert.equal(afterRelease?.rooms[0]?.isActive, false);

    // 2. Uji concurrent double booking pada slot & ruangan yang sama (gabungan R1+R2)
    const slotStart = new Date("2027-06-16T13:00:00+07:00");
    const slotEnd = new Date("2027-06-16T15:00:00+07:00");

    const attemptBooking = async (suffix: string, roomIds: string[]) => {
      return db.$transaction(async (tx) => {
        const booking = await tx.booking.create({
          data: {
            code: `BK-CC-${suffix}-${Date.now()}`,
            guestName: `Concurrent ${suffix}`,
            guestPhone: "081200009992",
            startsAt: slotStart,
            endsAt: slotEnd,
            status: BookingStatus.HOLD,
            holdExpiresAt: new Date(Date.now() + 45 * 60_000),
            roomSubtotal: 200_000,
            total: 200_000,
            rooms: {
              create: roomIds.map((roomId) => ({
                roomId,
                startsAt: slotStart,
                endsAt: slotEnd,
                isActive: true,
              })),
            },
          },
        });
        createdBookingIds.push(booking.id);
        return booking;
      });
    };

    const results = await Promise.allSettled([
      attemptBooking("A", [r1.id, r2.id]),
      attemptBooking("B", [r2.id]),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    if (rejected[0]?.status === "rejected") {
      assert.equal(isOverlapError(rejected[0].reason), true);
    }
  } finally {
    if (createdBookingIds.length > 0) {
      await db.booking.deleteMany({
        where: { id: { in: createdBookingIds } },
      });
    }
    await db.$disconnect();
  }
});

test("HOLD yang sudah ada pembayaran tidak otomatis kedaluwarsa & DEBIT didukung", async (t) => {
  assert.ok(PAYMENT_METHODS.includes("DEBIT"));

  const pastExpiry = new Date(Date.now() - 60_000);
  assert.equal(
    getEffectiveBookingStatus(
      BookingStatus.HOLD,
      pastExpiry,
      new Date(),
      false,
    ),
    BookingStatus.EXPIRED,
  );
  assert.equal(
    getEffectiveBookingStatus(BookingStatus.HOLD, pastExpiry, new Date(), true),
    BookingStatus.HOLD,
  );

  const room = await db.room.findFirst({
    where: { slug: "saguaro", isActive: true },
  });
  if (!room) {
    t.skip("Room seed belum tersedia di database");
    return;
  }

  let bookingId: string | null = null;
  try {
    const startsAt = new Date("2027-07-10T10:00:00+07:00");
    const endsAt = new Date("2027-07-10T12:00:00+07:00");
    const created = await db.booking.create({
      data: {
        code: `BK-PAIDHOLD-${Date.now()}`,
        guestName: "Paid Hold Test",
        guestPhone: "081200008881",
        startsAt,
        endsAt,
        status: BookingStatus.HOLD,
        holdExpiresAt: pastExpiry,
        roomSubtotal: 100_000,
        total: 100_000,
        paidTotal: 100_000,
        rooms: {
          create: {
            roomId: room.id,
            startsAt,
            endsAt,
            isActive: true,
          },
        },
      },
    });
    bookingId = created.id;

    const didExpire = await expireBookingIfDue(created.id);
    assert.equal(didExpire, false);

    await db.$transaction(async (tx) => {
      const released = await releaseExpiredHoldsForSlot(
        tx,
        [room.id],
        startsAt,
        endsAt,
      );
      assert.equal(released, 0);
    });

    const refreshed = await db.booking.findUnique({
      where: { id: created.id },
      include: { rooms: true },
    });
    assert.equal(refreshed?.status, BookingStatus.HOLD);
    assert.equal(refreshed?.rooms[0]?.isActive, true);
  } finally {
    if (bookingId) {
      await db.booking.deleteMany({ where: { id: bookingId } });
    }
    await db.$disconnect();
  }
});

test("DB: batal cepat ditolak untuk booking berbayar, refund HOLD berbayar berhasil, refund CONFIRMED lewat H-1 ditolak", async (t) => {
  const room = await db.room.findFirst({
    where: { slug: "saguaro", isActive: true },
  });
  if (!room) {
    t.skip("Room seed belum tersedia di database");
    return;
  }

  const createdIds: string[] = [];
  try {
    // 1 & 2. HOLD berbayar: batal cepat ditolak, refund HOLD berhasil (slot lepas + payment REFUNDED)
    const holdStart = new Date("2027-08-10T10:00:00+07:00");
    const holdEnd = new Date("2027-08-10T12:00:00+07:00");
    const holdPaid = await db.booking.create({
      data: {
        code: `BK-HPAY-${Date.now()}`,
        guestName: "Paid Hold Refund",
        guestPhone: "081200007771",
        startsAt: holdStart,
        endsAt: holdEnd,
        status: BookingStatus.HOLD,
        holdExpiresAt: new Date(Date.now() + 30 * 60_000),
        roomSubtotal: 100_000,
        total: 100_000,
        paidTotal: 100_000,
        rooms: {
          create: {
            roomId: room.id,
            startsAt: holdStart,
            endsAt: holdEnd,
            isActive: true,
          },
        },
        payments: {
          create: {
            invoiceNumber: `INV-TEST-${Date.now()}-1`,
            amount: 100_000,
            method: "TRANSFER",
            status: PaymentStatus.PAID,
            paidAt: new Date(),
          },
        },
      },
    });
    createdIds.push(holdPaid.id);

    await assert.rejects(
      () =>
        updateBookingStatusService({
          bookingId: holdPaid.id,
          status: "CANCELLED",
          adminId: "admin-test",
        }),
      /jalur Refund/i,
    );

    await refundBookingService({
      bookingId: holdPaid.id,
      adminId: "admin-test",
      reason: "Customer batal sebelum konfirmasi",
    });

    const afterHoldRefund = await db.booking.findUnique({
      where: { id: holdPaid.id },
      include: { rooms: true, payments: true },
    });
    assert.equal(afterHoldRefund?.status, BookingStatus.CANCELLED);
    assert.equal(afterHoldRefund?.refundAmount, 100_000);
    assert.equal(afterHoldRefund?.rooms[0]?.isActive, false);
    assert.equal(afterHoldRefund?.payments[0]?.status, PaymentStatus.REFUNDED);

    // 3. CONFIRMED lewat H-1 ditolak
    const confStart = new Date("2027-08-12T10:00:00+07:00");
    const confEnd = new Date("2027-08-12T12:00:00+07:00");
    const confirmedBooking = await db.booking.create({
      data: {
        code: `BK-H1-${Date.now()}`,
        guestName: "Confirmed Late Refund",
        guestPhone: "081200007772",
        startsAt: confStart,
        endsAt: confEnd,
        status: BookingStatus.CONFIRMED,
        roomSubtotal: 100_000,
        total: 100_000,
        paidTotal: 100_000,
        rooms: {
          create: {
            roomId: room.id,
            startsAt: confStart,
            endsAt: confEnd,
            isActive: true,
          },
        },
        payments: {
          create: {
            invoiceNumber: `INV-TEST-${Date.now()}-2`,
            amount: 100_000,
            method: "QRIS",
            status: PaymentStatus.PAID,
            paidAt: new Date(),
          },
        },
      },
    });
    createdIds.push(confirmedBooking.id);

    const afterDeadlineNow = new Date("2027-08-12T00:01:00+07:00");
    await assert.rejects(
      () =>
        refundBookingService({
          bookingId: confirmedBooking.id,
          adminId: "admin-test",
          reason: "Telat ajukan refund",
          now: afterDeadlineNow,
        }),
      /Batas H-1/i,
    );

    const stillConfirmed = await db.booking.findUnique({
      where: { id: confirmedBooking.id },
    });
    assert.equal(stillConfirmed?.status, BookingStatus.CONFIRMED);
  } finally {
    if (createdIds.length > 0) {
      await db.payment.deleteMany({ where: { bookingId: { in: createdIds } } });
      await db.booking.deleteMany({ where: { id: { in: createdIds } } });
    }
    await db.$disconnect();
  }
});

test("Login worker dengan akun ADMIN/MEMBER tidak membuat sesi dan tampilkan error umum", async () => {
  const uniqueSuffix = `${Date.now()}`;
  const password = "TestPassword123!";
  const passwordHash = await hash(password, 4);
  const createdUserIds: string[] = [];

  try {
    const adminUser = await db.user.create({
      data: {
        name: "Temp Admin Test",
        phone: `08999${uniqueSuffix.slice(-7)}1`,
        email: `temp-admin-${uniqueSuffix}@example.com`,
        passwordHash,
        role: Role.ADMIN,
        isActive: true,
      },
    });
    createdUserIds.push(adminUser.id);

    const memberUser = await db.user.create({
      data: {
        name: "Temp Member Test",
        phone: `08999${uniqueSuffix.slice(-7)}2`,
        email: `temp-member-${uniqueSuffix}@example.com`,
        passwordHash,
        role: Role.MEMBER,
        isActive: true,
      },
    });
    createdUserIds.push(memberUser.id);

    let signInCalls = 0;
    const signInSpy = async () => {
      signInCalls += 1;
    };

    const adminRes = await authenticateWithRole({
      identifier: adminUser.phone,
      password,
      expectedRole: Role.WORKER,
      signInFn: signInSpy,
    });
    assert.deepEqual(adminRes, { success: false, error: GENERIC_LOGIN_ERROR });
    assert.equal(signInCalls, 0);

    const memberRes = await authenticateWithRole({
      identifier: memberUser.email!,
      password,
      expectedRole: Role.WORKER,
      signInFn: signInSpy,
    });
    assert.deepEqual(memberRes, {
      success: false,
      error: GENERIC_LOGIN_ERROR,
    });
    assert.equal(signInCalls, 0);

    const wrongPassRes = await authenticateWithRole({
      identifier: adminUser.phone,
      password: "WrongPassword999!",
      expectedRole: Role.WORKER,
      signInFn: signInSpy,
    });
    assert.deepEqual(wrongPassRes, {
      success: false,
      error: GENERIC_LOGIN_ERROR,
    });
    assert.equal(signInCalls, 0);
  } finally {
    if (createdUserIds.length > 0) {
      await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await db.$disconnect();
  }
});
