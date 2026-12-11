import "./helpers/test-env";
import assert from "node:assert/strict";
import test, { before } from "node:test";
import { db } from "../src/lib/db";
import { createBookingCore } from "../src/features/booking/actions/create-booking";
import { RedemptionStatus } from "@prisma/client";
import { randomUUID } from "crypto";
import { truncateAll } from "./helpers/test-env";

before(truncateAll);

function tomorrowDate() {
  const d = new Date(Date.now() + 86400000);
  return d.toISOString().slice(0, 10);
}

test("createBookingCore voucher nominal tanpa addon", async () => {
  const id = randomUUID();
  let booking: any;
  const user = await db.user.create({
    data: {
      name: `${id}:u`,
      phone: `08${id.slice(0, 11)}`,
      email: `${id}@t.local`,
      passwordHash: "x",
      role: "MEMBER",
    },
  });
  const room = await db.room.create({
    data: {
      name: `${id}:r`,
      slug: `${id}`,
      qrToken: id,
      capacity: 10,
      maxGuestCount: 10,
      hourlyRate: 50000,
      isActive: true,
      isBookable: true,
    },
  });
  const tier = await db.voucherTier.create({
    data: { name: `${id}:t`, value: 10000, pointCost: 1, isActive: true },
  });
  const v = await db.voucherRedemption.create({
    data: {
      userId: user.id,
      tierId: tier.id,
      code: `${id}:v`,
      status: RedemptionStatus.ACTIVE,
      expiresAt: new Date(Date.now() + 86400000),
    },
  });

  const r = await createBookingCore(
    {
      date: tomorrowDate(),
      startHour: 10,
      durationHours: 2,
      roomIds: [room.id],
      guestName: "Guest Test",
      guestPhone: "081234567890",
      addons: [],
      redemptionId: v.id,
    },
    user.id,
    db,
  );

  if (!r.success) console.log("Error:", r.error);
  assert.equal(r.success, true);
  if (r.success) {
    booking = await db.booking.findUnique({ where: { code: r.code } });
    assert.equal(booking?.discount, 10000);
    assert.equal(booking?.total, 90000);
  }

  await db.$transaction(async (tx) => {
    if (booking?.id) {
      await tx.bookingEvent.deleteMany({ where: { bookingId: booking.id } });
      await tx.payment.deleteMany({ where: { bookingId: booking.id } });
      await tx.bookingAddon.deleteMany({ where: { bookingId: booking.id } });
      await tx.bookingRoom.deleteMany({ where: { bookingId: booking.id } });
      await tx.booking.delete({ where: { id: booking.id } });
    }
    await tx.voucherRedemption.deleteMany({ where: { id: { in: [v.id] } } });
    await tx.voucherTier.deleteMany({ where: { id: { in: [tier.id] } } });
    await tx.room.deleteMany({ where: { id: { in: [room.id] } } });
    await tx.user.deleteMany({ where: { id: { in: [user.id] } } });
  });
});

test("createBookingCore paralel satu sukses", async () => {
  const id = randomUUID();
  let bookingA: any, bookingB: any;
  const user = await db.user.create({
    data: {
      name: `${id}:u`,
      phone: `08${id.slice(0, 11)}`,
      email: `${id}@t.local`,
      passwordHash: "x",
      role: "MEMBER",
    },
  });
  const r1 = await db.room.create({
    data: {
      name: `${id}:r1`,
      slug: `${id}:r1`,
      qrToken: `${id}:q1`,
      capacity: 10,
      maxGuestCount: 10,
      hourlyRate: 50000,
      isActive: true,
      isBookable: true,
    },
  });
  const r2 = await db.room.create({
    data: {
      name: `${id}:r2`,
      slug: `${id}:r2`,
      qrToken: `${id}:q2`,
      capacity: 10,
      maxGuestCount: 10,
      hourlyRate: 50000,
      isActive: true,
      isBookable: true,
    },
  });
  const tier = await db.voucherTier.create({
    data: { name: `${id}:t`, value: 10000, pointCost: 1, isActive: true },
  });
  const v = await db.voucherRedemption.create({
    data: {
      userId: user.id,
      tierId: tier.id,
      code: `${id}:v`,
      status: RedemptionStatus.ACTIVE,
      expiresAt: new Date(Date.now() + 86400000),
    },
  });

  const [a, b] = await Promise.all([
    createBookingCore(
      {
        date: tomorrowDate(),
        startHour: 10,
        durationHours: 2,
        roomIds: [r1.id],
        guestName: "Guest Test",
        guestPhone: "081234567890",
        addons: [],
        redemptionId: v.id,
      },
      user.id,
      db,
    ),
    createBookingCore(
      {
        date: tomorrowDate(),
        startHour: 14,
        durationHours: 2,
        roomIds: [r2.id],
        guestName: "Guest Test",
        guestPhone: "081234567891",
        addons: [],
        redemptionId: v.id,
      },
      user.id,
      db,
    ),
  ]);

  const succ = [a, b].filter((x) => x.success).length;
  assert.equal(succ, 1);
  if (a.success)
    bookingA = await db.booking.findUnique({ where: { code: a.code } });
  if (b.success)
    bookingB = await db.booking.findUnique({ where: { code: b.code } });

  await db.$transaction(async (tx) => {
    if (bookingA?.id) {
      await tx.bookingEvent.deleteMany({ where: { bookingId: bookingA.id } });
      await tx.payment.deleteMany({ where: { bookingId: bookingA.id } });
      await tx.bookingAddon.deleteMany({ where: { bookingId: bookingA.id } });
      await tx.bookingRoom.deleteMany({ where: { bookingId: bookingA.id } });
      await tx.booking.delete({ where: { id: bookingA.id } });
    }
    if (bookingB?.id) {
      await tx.bookingEvent.deleteMany({ where: { bookingId: bookingB.id } });
      await tx.payment.deleteMany({ where: { bookingId: bookingB.id } });
      await tx.bookingAddon.deleteMany({ where: { bookingId: bookingB.id } });
      await tx.bookingRoom.deleteMany({ where: { bookingId: bookingB.id } });
      await tx.booking.delete({ where: { id: bookingB.id } });
    }
    await tx.voucherRedemption.deleteMany({ where: { id: { in: [v.id] } } });
    await tx.voucherTier.deleteMany({ where: { id: { in: [tier.id] } } });
    await tx.room.deleteMany({ where: { id: { in: [r1.id, r2.id] } } });
    await tx.user.deleteMany({ where: { id: { in: [user.id] } } });
  });
});
