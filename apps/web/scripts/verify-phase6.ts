import assert from "node:assert/strict";
import { BookingStatus } from "@prisma/client";
import { db } from "../src/lib/db";
import { isOverlapError } from "../src/lib/prisma-errors";
import {
  expireBookingIfDue,
  getEffectiveBookingStatus,
} from "../src/features/booking/services/hold-expiry";

const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

async function main() {
  const constraint = await db.$queryRaw<{ count: bigint }[]>`
    SELECT count(*)::bigint AS count
    FROM pg_constraint
    WHERE conname = 'no_overlapping_active_room_bookings'
  `;
  assert.equal(
    Number(constraint[0]?.count ?? 0),
    1,
    "exclusion constraint missing",
  );

  const room = await db.room.findFirst({
    where: { isActive: true, isBookable: true },
    select: { id: true },
  });
  assert.ok(room, "no bookable room available");

  const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const endsAt = new Date(startsAt.getTime() + 2 * 60 * 60 * 1000);
  let overlapRejected = false;
  try {
    await db.$transaction(async (tx) => {
      await tx.booking.create({
        data: {
          code: `VERIFY-A-${stamp}`,
          guestName: "Verifikasi A",
          guestPhone: "080000000001",
          startsAt,
          endsAt,
          status: BookingStatus.CONFIRMED,
          roomSubtotal: 0,
          total: 0,
          rooms: {
            create: { roomId: room.id, startsAt, endsAt, isActive: true },
          },
        },
      });
      await tx.booking.create({
        data: {
          code: `VERIFY-B-${stamp}`,
          guestName: "Verifikasi B",
          guestPhone: "080000000002",
          startsAt: new Date(startsAt.getTime() + 60 * 60 * 1000),
          endsAt: new Date(endsAt.getTime() + 60 * 60 * 1000),
          status: BookingStatus.CONFIRMED,
          roomSubtotal: 0,
          total: 0,
          rooms: {
            create: {
              roomId: room.id,
              startsAt: new Date(startsAt.getTime() + 60 * 60 * 1000),
              endsAt: new Date(endsAt.getTime() + 60 * 60 * 1000),
              isActive: true,
            },
          },
        },
      });
    });
  } catch (error) {
    overlapRejected = isOverlapError(error);
  }
  assert.equal(
    overlapRejected,
    true,
    "overlapping BookingRoom was not rejected",
  );

  const effective = getEffectiveBookingStatus(
    BookingStatus.HOLD,
    new Date(Date.now() - 60_000),
  );
  assert.equal(
    effective,
    BookingStatus.EXPIRED,
    "effective status mapping failed",
  );

  const expiredCode = `VERIFY-EXP-${stamp}`;
  const expiredBooking = await db.booking.create({
    data: {
      code: expiredCode,
      guestName: "Verifikasi Expired",
      guestPhone: "080000000003",
      startsAt,
      endsAt,
      status: BookingStatus.HOLD,
      holdExpiresAt: new Date(Date.now() - 60_000),
      roomSubtotal: 0,
      total: 0,
      rooms: { create: { roomId: room.id, startsAt, endsAt, isActive: true } },
    },
  });

  try {
    const first = await expireBookingIfDue(expiredBooking.id);
    const second = await expireBookingIfDue(expiredBooking.id);
    assert.equal(first, true, "first expiry did not transition booking");
    assert.equal(second, false, "expiry is not idempotent");

    const stored = await db.booking.findUniqueOrThrow({
      where: { id: expiredBooking.id },
      include: { rooms: true, events: true },
    });
    assert.equal(stored.status, BookingStatus.EXPIRED, "booking not expired");
    assert.equal(
      stored.rooms.every((item) => !item.isActive),
      true,
      "room slot still active",
    );
    assert.equal(
      stored.events.filter((item) => item.type === "EXPIRED").length,
      1,
      "expiry event count wrong",
    );
  } finally {
    await db.booking.delete({ where: { id: expiredBooking.id } });
  }

  console.log("Phase 6 verification passed");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
