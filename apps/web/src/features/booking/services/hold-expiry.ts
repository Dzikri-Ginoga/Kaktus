import {
  BookingEventType,
  BookingStatus,
  Prisma,
  RedemptionStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import { getHoldDurationMinutes } from "@/lib/system-settings";

export function getEffectiveBookingStatus(
  status: BookingStatus,
  holdExpiresAt: Date | null,
  now: Date = new Date(),
  hasPaid: boolean = false,
): BookingStatus {
  if (
    !hasPaid &&
    status === BookingStatus.HOLD &&
    holdExpiresAt &&
    holdExpiresAt.getTime() <= now.getTime()
  ) {
    return BookingStatus.EXPIRED;
  }
  return status;
}

async function releaseExpiredIds(tx: Prisma.TransactionClient, ids: string[]) {
  if (!ids.length) return;
  await tx.bookingRoom.updateMany({
    where: { bookingId: { in: ids }, isActive: true },
    data: { isActive: false },
  });

  // Lepaskan dan aktifkan kembali voucher dari booking HOLD yang kedaluwarsa
  const bookingsWithVoucher = await tx.booking.findMany({
    where: { id: { in: ids }, redemptionId: { not: null } },
    select: {
      id: true,
      redemptionId: true,
      redemption: { select: { expiresAt: true } },
    },
  });
  if (bookingsWithVoucher.length > 0) {
    const nowMs = Date.now();
    await tx.booking.updateMany({
      where: { id: { in: bookingsWithVoucher.map((b) => b.id) } },
      data: { redemptionId: null },
    });
    for (const item of bookingsWithVoucher) {
      if (!item.redemptionId) continue;
      const isExpired =
        item.redemption?.expiresAt !== null &&
        item.redemption?.expiresAt !== undefined &&
        item.redemption.expiresAt.getTime() <= nowMs;
      await tx.voucherRedemption.update({
        where: { id: item.redemptionId },
        data: {
          status: isExpired
            ? RedemptionStatus.EXPIRED
            : RedemptionStatus.ACTIVE,
          usedAt: null,
        },
      });
    }
  }

  const holdMinutes = await getHoldDurationMinutes(tx);
  await tx.bookingEvent.createMany({
    data: ids.map((bookingId) => ({
      bookingId,
      type: BookingEventType.EXPIRED,
      note: `Batas waktu penahanan slot (${holdMinutes} menit) telah berakhir`,
    })),
  });
  await tx.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NULL, status = 'ACTIVE'::"RedemptionStatus"
    WHERE id IN (
      SELECT "redemptionId" FROM "Booking"
      WHERE id IN (${Prisma.join(ids)})
        AND "redemptionId" IS NOT NULL
    )
  `;
  await tx.booking.updateMany({
    where: { id: { in: ids }, redemptionId: { not: null } },
    data: { redemptionId: null },
  });
}

export async function expireDueHolds(limit = 500): Promise<number> {
  const setting = await db.systemSetting.findUnique({
    where: { key: "auto_cancel_expired_holds" },
    select: { value: true },
  });
  if (setting?.value === "false") return 0;

  return db.$transaction(async (tx) => {
    const expired = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "Booking"
      SET status = 'EXPIRED'::"BookingStatus", "updatedAt" = NOW()
      WHERE id IN (
        SELECT id FROM "Booking"
        WHERE status = 'HOLD'::"BookingStatus"
          AND "holdExpiresAt" < NOW()
          AND "paidTotal" <= 0
          AND NOT EXISTS (
            SELECT 1 FROM "Payment" p
            WHERE p."bookingId" = "Booking".id
              AND p.status = 'PAID'::"PaymentStatus"
          )
        ORDER BY "holdExpiresAt" ASC
        LIMIT ${limit}
      )
      RETURNING id
    `;
    const ids = expired.map((row) => row.id);
    await releaseExpiredIds(tx, ids);
    return ids.length;
  });
}

export async function expireBookingIfDue(bookingId: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const expired = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "Booking"
      SET status = 'EXPIRED'::"BookingStatus", "updatedAt" = NOW()
      WHERE id = ${bookingId}
        AND status = 'HOLD'::"BookingStatus"
        AND "holdExpiresAt" < NOW()
        AND "paidTotal" <= 0
        AND NOT EXISTS (
          SELECT 1 FROM "Payment" p
          WHERE p."bookingId" = "Booking".id
            AND p.status = 'PAID'::"PaymentStatus"
        )
      RETURNING id
    `;
    const ids = expired.map((row) => row.id);
    await releaseExpiredIds(tx, ids);
    return ids.length > 0;
  });
}

export async function releaseExpiredHoldsForSlot(
  tx: Prisma.TransactionClient,
  roomIds: string[],
  startsAt: Date,
  endsAt: Date,
): Promise<number> {
  if (!roomIds.length) return 0;
  const expired = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "Booking" b
    SET status = 'EXPIRED'::"BookingStatus", "updatedAt" = NOW()
    WHERE b.status = 'HOLD'::"BookingStatus"
      AND b."holdExpiresAt" < NOW()
      AND b."paidTotal" <= 0
      AND NOT EXISTS (
        SELECT 1 FROM "Payment" p
        WHERE p."bookingId" = b.id
          AND p.status = 'PAID'::"PaymentStatus"
      )
      AND EXISTS (
        SELECT 1 FROM "BookingRoom" br
        WHERE br."bookingId" = b.id
          AND br."isActive" = true
          AND br."roomId" IN (${Prisma.join(roomIds)})
          AND br."startsAt" < ${endsAt}
          AND br."endsAt" > ${startsAt}
      )
    RETURNING b.id
  `;
  const ids = expired.map((row) => row.id);
  await releaseExpiredIds(tx, ids);
  return ids.length;
}
