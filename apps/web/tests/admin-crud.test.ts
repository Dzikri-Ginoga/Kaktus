import test from "node:test";
import assert from "node:assert/strict";
import {
  BookingStatus,
  PaymentStatus,
  PointReason,
  Role,
} from "@prisma/client";
import { hash } from "bcryptjs";
import { db } from "../src/lib/db";
import { validateRoomPhotoPath } from "../src/lib/room-photo-storage";
import {
  resolveEffectiveBookingTotal,
  shouldPreserveStoredRoomSubtotal,
} from "../src/lib/booking-pricing";
import {
  getAdminBookings,
  getAdminPosCatalog,
  getAdminResources,
} from "../src/features/admin/queries/admin-queries";
import {
  refundBookingService,
  reverseBookingPaymentService,
  updateWorkerShiftService,
} from "../src/features/admin/services/booking-status-service";
import { voidSaleService } from "../src/features/admin/services/catalog-service";

test("Foto ruangan: hanya prefix rooms/ yang diizinkan, path traversal & monitoring/ ditolak", () => {
  assert.equal(
    validateRoomPhotoPath(["rooms", "room-1", "photo.jpg"]),
    "rooms/room-1/photo.jpg",
  );
  assert.equal(
    validateRoomPhotoPath(["monitoring", "worker-1", "evidence.jpg"]),
    null,
  );
  assert.equal(
    validateRoomPhotoPath(["rooms", "..", "monitoring", "evidence.jpg"]),
    null,
  );
  assert.equal(
    validateRoomPhotoPath(["rooms", "%2e%2e", "monitoring", "evidence.jpg"]),
    null,
  );
  assert.equal(validateRoomPhotoPath(["rooms", "sub\\file.jpg"]), null);
  assert.equal(validateRoomPhotoPath(["rooms"]), null);
  assert.equal(validateRoomPhotoPath([]), null);
});

test("DB: snapshot harga lama terjaga saat master harga berubah & item nonaktif", async (t) => {
  const room = await db.room.findFirst({
    where: { slug: "saguaro", isActive: true },
  });
  const addon = await db.addon.findFirst({ where: { isActive: true } });
  const fnbPkg = await db.fnbPackage.findFirst({ where: { isActive: true } });
  if (!room || !addon || !fnbPkg) {
    t.skip("Master data seed belum lengkap");
    return;
  }

  const origRoomRate = room.hourlyRate;
  const origAddonPrice = addon.price;
  const origPkgPrice = fnbPkg.pricePerPerson;
  let bookingId: string | null = null;

  try {
    const startsAt = new Date("2027-09-10T10:00:00+07:00");
    const endsAt = new Date("2027-09-10T12:00:00+07:00");

    const booking = await db.booking.create({
      data: {
        code: `BK-SNAP-${Date.now()}`,
        guestName: "Snapshot Test",
        guestPhone: "081200006661",
        startsAt,
        endsAt,
        status: BookingStatus.HOLD,
        holdExpiresAt: new Date(Date.now() + 45 * 60_000),
        roomSubtotal: origRoomRate * 2,
        addonSubtotal: origAddonPrice,
        fnbSubtotal: origPkgPrice * 2,
        total: origRoomRate * 2 + origAddonPrice + origPkgPrice * 2,
        rooms: {
          create: {
            roomId: room.id,
            hourlyRate: origRoomRate,
            startsAt,
            endsAt,
            isActive: true,
          },
        },
        addons: {
          create: {
            addonId: addon.id,
            quantity: 1,
            unitPrice: origAddonPrice,
          },
        },
        fnbItems: {
          create: {
            fnbPackageId: fnbPkg.id,
            itemName: fnbPkg.name,
            unitPrice: origPkgPrice,
            quantity: 2,
          },
        },
      },
      include: { rooms: true, addons: true, fnbItems: true },
    });
    bookingId = booking.id;

    // Ubah harga master
    await db.room.update({
      where: { id: room.id },
      data: { hourlyRate: origRoomRate + 50_000 },
    });
    await db.addon.update({
      where: { id: addon.id },
      data: { price: origAddonPrice + 25_000 },
    });
    await db.fnbPackage.update({
      where: { id: fnbPkg.id },
      data: { pricePerPerson: origPkgPrice + 15_000 },
    });

    // Pastikan booking lama & snapshot-nya tidak berubah
    const afterChange = await db.booking.findUnique({
      where: { id: booking.id },
      include: { rooms: true, addons: true, fnbItems: true },
    });
    assert.equal(afterChange?.total, booking.total);
    assert.equal(afterChange?.rooms[0]?.hourlyRate, origRoomRate);
    assert.equal(afterChange?.addons[0]?.unitPrice, origAddonPrice);
    assert.equal(afterChange?.fnbItems[0]?.unitPrice, origPkgPrice);
  } finally {
    await db.room.update({
      where: { id: room.id },
      data: { hourlyRate: origRoomRate },
    });
    await db.addon.update({
      where: { id: addon.id },
      data: { price: origAddonPrice },
    });
    await db.fnbPackage.update({
      where: { id: fnbPkg.id },
      data: { pricePerPerson: origPkgPrice },
    });
    if (bookingId) {
      await db.booking.deleteMany({ where: { id: bookingId } });
    }
    await db.$disconnect();
  }
});

test("DB: entri pembalik pembayaran (validasi, race-safe, kurang bayar CONFIRMED, refund bersih)", async (t) => {
  const room = await db.room.findFirst({
    where: { slug: "saguaro", isActive: true },
  });
  if (!room) {
    t.skip("Room seed belum tersedia");
    return;
  }

  const createdIds: string[] = [];
  try {
    const startsAt = new Date("2027-09-15T10:00:00+07:00");
    const endsAt = new Date("2027-09-15T12:00:00+07:00");

    const booking = await db.booking.create({
      data: {
        code: `BK-REV-${Date.now()}`,
        guestName: "Reversal Test",
        guestPhone: "081200006662",
        startsAt,
        endsAt,
        status: BookingStatus.CONFIRMED,
        roomSubtotal: 100_000,
        total: 100_000,
        paidTotal: 100_000,
        rooms: {
          create: {
            roomId: room.id,
            hourlyRate: 50_000,
            startsAt,
            endsAt,
            isActive: true,
          },
        },
        payments: {
          create: {
            invoiceNumber: `INV-REVTEST-${Date.now()}`,
            amount: 100_000,
            method: "TRANSFER",
            status: PaymentStatus.PAID,
            paidAt: new Date(),
          },
        },
      },
      include: { payments: true },
    });
    createdIds.push(booking.id);
    const origPay = booking.payments[0]!;

    // Concurrent double-click: 2x pembalik @60.000 pada pembayaran 100.000 -> hanya 1 boleh berhasil
    const race = await Promise.allSettled([
      reverseBookingPaymentService({
        bookingId: booking.id,
        paymentId: origPay.id,
        amount: 60_000,
        reason: "Koreksi kelebihan catat 1",
        adminId: "admin-test",
      }),
      reverseBookingPaymentService({
        bookingId: booking.id,
        paymentId: origPay.id,
        amount: 60_000,
        reason: "Koreksi kelebihan catat 2",
        adminId: "admin-test",
      }),
    ]);
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(race.filter((r) => r.status === "rejected").length, 1);

    // Status booking tetap CONFIRMED meski jadi kurang bayar (paidTotal = 40.000 < 100.000)
    const afterRev = await db.booking.findUnique({
      where: { id: booking.id },
      include: { payments: true },
    });
    assert.equal(afterRev?.status, BookingStatus.CONFIRMED);
    assert.equal(afterRev?.paidTotal, 40_000);
    assert.equal(afterRev?.payments.length, 2);

    // Refund sesudahnya hanya sebesar pembayaran bersih (40.000)
    await refundBookingService({
      bookingId: booking.id,
      adminId: "admin-test",
      reason: "Refund bersih setelah koreksi",
      now: new Date("2027-09-14T10:00:00+07:00"),
    });

    const afterRefund = await db.booking.findUnique({
      where: { id: booking.id },
    });
    assert.equal(afterRefund?.status, BookingStatus.CANCELLED);
    assert.equal(afterRefund?.refundAmount, 40_000);

    // Tidak bisa buat pembalik setelah CANCELLED/refunded
    await assert.rejects(
      () =>
        reverseBookingPaymentService({
          bookingId: booking.id,
          paymentId: origPay.id,
          amount: 10_000,
          reason: "Coba balik setelah refund",
          adminId: "admin-test",
        }),
      /dibatalkan, kedaluwarsa, atau di-refund/i,
    );
  } finally {
    if (createdIds.length > 0) {
      await db.payment.deleteMany({ where: { bookingId: { in: createdIds } } });
      await db.booking.deleteMany({ where: { id: { in: createdIds } } });
    }
    await db.$disconnect();
  }
});

test("DB: void kasir tidak bisa 2x, poin bisa minus jika terpakai, dan keluar dari laporan", async (t) => {
  const menu = await db.menuItem.findFirst({ where: { isAvailable: true } });
  const admin = await db.user.findFirst({ where: { role: Role.ADMIN } });
  if (!menu || !admin) {
    t.skip("Menu/Admin seed belum tersedia");
    return;
  }

  const suffix = `${Date.now()}`;
  const passwordHash = await hash("MemberPass123!", 4);
  let memberId: string | null = null;
  let saleId: string | null = null;

  try {
    const member = await db.user.create({
      data: {
        name: "Void Member Test",
        phone: `08988${suffix.slice(-7)}1`,
        passwordHash,
        role: Role.MEMBER,
        isActive: true,
      },
    });
    memberId = member.id;

    const sale = await db.sale.create({
      data: {
        receiptNumber: `POS-VOID-${suffix}`,
        memberId: member.id,
        total: 50_000,
        paymentMethod: "CASH",
        createdById: admin.id,
        items: {
          create: {
            menuItemId: menu.id,
            itemName: menu.name,
            quantity: 1,
            unitPrice: 50_000,
            subtotal: 50_000,
          },
        },
        points: {
          create: {
            userId: member.id,
            delta: 50,
            reason: PointReason.SALE_COMPLETED,
            note: "Poin test",
          },
        },
      },
    });
    saleId = sale.id;

    // Simulasikan poin sudah terpakai (-40) sehingga sisa 10; void akan menarik 50 -> saldo -40
    await db.pointLedger.create({
      data: {
        userId: member.id,
        delta: -40,
        reason: PointReason.VOUCHER_REDEEMED,
        note: "Pakai poin test",
      },
    });

    const voidRes = await voidSaleService({
      saleId: sale.id,
      adminId: admin.id,
      reason: "Salah input item",
    });
    assert.equal(voidRes.reversedPoints, 50);

    // Void kedua kali ditolak
    await assert.rejects(
      () =>
        voidSaleService({
          saleId: sale.id,
          adminId: admin.id,
          reason: "Void ulang",
        }),
      /sudah di-void/i,
    );

    // Cek saldo member menjadi -40 (minus)
    const sum = await db.pointLedger.aggregate({
      where: { userId: member.id },
      _sum: { delta: true },
    });
    assert.equal(sum._sum.delta, -40);

    // Cek sale tidak muncul di query laporan aktif (voidedAt: null)
    const activeCount = await db.sale.count({
      where: { id: sale.id, voidedAt: null },
    });
    assert.equal(activeCount, 0);
  } finally {
    if (memberId) {
      await db.pointLedger.deleteMany({ where: { userId: memberId } });
    }
    if (saleId) {
      await db.sale.deleteMany({ where: { id: saleId } });
    }
    if (memberId) {
      await db.user.deleteMany({ where: { id: memberId } });
    }
    await db.$disconnect();
  }
});

test("DB: edit shift cek bentrok ruangan & worker, serta tolak ubah inti jika ada laporan", async (t) => {
  const workers = await db.user.findMany({
    where: { role: Role.WORKER, isActive: true },
    take: 2,
  });
  const rooms = await db.room.findMany({
    where: { isActive: true, isBookable: true },
    take: 2,
  });
  if (workers.length < 2 || rooms.length < 2) {
    t.skip("Worker/Room seed kurang dari 2");
    return;
  }

  const [w1, w2] = workers;
  const [r1, r2] = rooms;
  const createdShiftIds: string[] = [];
  let reportId: string | null = null;

  try {
    const s1 = await db.workerShift.create({
      data: {
        workerId: w1.id,
        roomId: r1.id,
        shiftName: "Shift Pagi",
        startsAt: new Date("2027-10-01T08:00:00+07:00"),
        endsAt: new Date("2027-10-01T12:00:00+07:00"),
      },
    });
    const s2 = await db.workerShift.create({
      data: {
        workerId: w2.id,
        roomId: r2.id,
        shiftName: "Shift Pagi 2",
        startsAt: new Date("2027-10-01T08:00:00+07:00"),
        endsAt: new Date("2027-10-01T12:00:00+07:00"),
      },
    });
    createdShiftIds.push(s1.id, s2.id);

    // Bentrok ruangan
    await assert.rejects(
      () =>
        updateWorkerShiftService({
          shiftId: s2.id,
          workerId: w2.id,
          roomId: r1.id,
          shiftName: "Shift Pagi 2",
          startsAt: new Date("2027-10-01T09:00:00+07:00"),
          endsAt: new Date("2027-10-01T11:00:00+07:00"),
          notes: null,
        }),
      /Ruangan sudah memiliki jadwal/i,
    );

    // Bentrok worker
    await assert.rejects(
      () =>
        updateWorkerShiftService({
          shiftId: s2.id,
          workerId: w1.id,
          roomId: r2.id,
          shiftName: "Shift Pagi 2",
          startsAt: new Date("2027-10-01T09:00:00+07:00"),
          endsAt: new Date("2027-10-01T11:00:00+07:00"),
          notes: null,
        }),
      /Worker sudah memiliki jadwal/i,
    );

    // Tambah laporan monitoring pada s1 -> tolak ubah jam/worker/ruangan, izinkan ubah catatan
    const rep = await db.monitoringReport.create({
      data: {
        workerId: w1.id,
        shiftId: s1.id,
        roomId: r1.id,
      },
    });
    reportId = rep.id;

    await assert.rejects(
      () =>
        updateWorkerShiftService({
          shiftId: s1.id,
          workerId: w1.id,
          roomId: r1.id,
          shiftName: "Shift Pagi",
          startsAt: new Date("2027-10-01T09:00:00+07:00"),
          endsAt: new Date("2027-10-01T13:00:00+07:00"),
          notes: null,
        }),
      /sudah memiliki laporan monitoring/i,
    );

    const updatedNotesOnly = await updateWorkerShiftService({
      shiftId: s1.id,
      workerId: w1.id,
      roomId: r1.id,
      shiftName: "Shift Pagi Updated",
      startsAt: s1.startsAt,
      endsAt: s1.endsAt,
      notes: "Catatan baru",
    });
    assert.equal(updatedNotesOnly.shiftName, "Shift Pagi Updated");
  } finally {
    if (reportId) {
      await db.monitoringReport.deleteMany({ where: { id: reportId } });
    }
    if (createdShiftIds.length > 0) {
      await db.workerShift.deleteMany({
        where: { id: { in: createdShiftIds } },
      });
    }
    await db.$disconnect();
  }
});

test("Total manual & pertahankan roomSubtotal booking lama", () => {
  assert.throws(
    () =>
      resolveEffectiveBookingTotal({
        autoTotal: 200_000,
        manualTotal: -1000,
        manualTotalReason: "Diskon",
      }),
    /tidak boleh negatif/i,
  );
  assert.throws(
    () =>
      resolveEffectiveBookingTotal({
        autoTotal: 200_000,
        manualTotal: 150_000,
        manualTotalReason: "ok",
      }),
    /minimal 3 karakter/i,
  );

  const manual = resolveEffectiveBookingTotal({
    autoTotal: 200_000,
    manualTotal: 150_000,
    manualTotalReason: "Diskon khusus",
  });
  assert.equal(manual.total, 150_000);
  assert.equal(manual.manualTotal, 150_000);

  const auto = resolveEffectiveBookingTotal({
    autoTotal: 200_000,
    manualTotal: null,
    manualTotalReason: null,
  });
  assert.equal(auto.total, 200_000);
  assert.equal(auto.manualTotal, null);

  const s1 = new Date("2027-10-05T10:00:00+07:00");
  const e1 = new Date("2027-10-05T12:00:00+07:00");
  assert.equal(
    shouldPreserveStoredRoomSubtotal({
      oldRoomIds: ["r2", "r1"],
      newRoomIds: ["r1", "r2"],
      oldStartsAt: s1,
      newStartsAt: new Date(s1.getTime()),
      oldEndsAt: e1,
      newEndsAt: new Date(e1.getTime()),
    }),
    true,
  );
  assert.equal(
    shouldPreserveStoredRoomSubtotal({
      oldRoomIds: ["r1"],
      newRoomIds: ["r1", "r2"],
      oldStartsAt: s1,
      newStartsAt: s1,
      oldEndsAt: e1,
      newEndsAt: e1,
    }),
    false,
  );
});

test("DB: pencarian Booking.code (case-insensitive & abaikan spasi) + pilihan kasir/form tidak terpotong 20", async () => {
  const uniqueCode = `BK-SRCH${Date.now().toString().slice(-4)}`;
  let bookingId: string | null = null;
  try {
    const startsAt = new Date("2027-11-01T10:00:00+07:00");
    const endsAt = new Date("2027-11-01T12:00:00+07:00");
    const created = await db.booking.create({
      data: {
        code: uniqueCode,
        guestName: "Search Code Test",
        guestPhone: "081200005551",
        startsAt,
        endsAt,
        status: BookingStatus.HOLD,
        holdExpiresAt: new Date(Date.now() + 45 * 60_000),
        roomSubtotal: 100_000,
        total: 100_000,
      },
    });
    bookingId = created.id;

    // Cari sebagian kode, huruf kecil, dan ada spasi
    const partialLowerWithSpaces = `  ${uniqueCode.slice(0, 6).toLowerCase()}  `;
    const res = await getAdminBookings(
      undefined,
      undefined,
      undefined,
      partialLowerWithSpaces,
      1,
    );
    assert.ok(res.items.some((b) => b.id === created.id));

    // Pastikan menu aktif di kasir & form reservasi tidak terpotong 20
    const activeMenuCount = await db.menuItem.count({
      where: { isAvailable: true },
    });
    const [posCatalog, resources] = await Promise.all([
      getAdminPosCatalog(),
      getAdminResources(),
    ]);
    assert.equal(posCatalog.menuItems.length, activeMenuCount);
    assert.equal(resources.menuItems.length, activeMenuCount);
  } finally {
    if (bookingId) {
      await db.booking.deleteMany({ where: { id: bookingId } });
    }
    await db.$disconnect();
  }
});
