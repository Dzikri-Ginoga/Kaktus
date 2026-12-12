import {
  BookingEventType,
  BookingStatus,
  PaymentStatus,
  PointReason,
} from "@prisma/client";
import { db } from "@/lib/db";
import { canModifyOrRefundConfirmedBooking } from "@/lib/booking-policy";
import { formatRupiah } from "@/lib/money";
import { expireBookingIfDue } from "@/features/booking/services/hold-expiry";

export async function updateBookingStatusService(input: {
  bookingId: string;
  status: "CONFIRMED" | "CANCELLED" | "COMPLETED";
  adminId: string;
}) {
  if (input.status === "CONFIRMED") {
    const expired = await expireBookingIfDue(input.bookingId);
    if (expired) {
      throw new Error(
        "Waktu HOLD sudah berakhir dan tidak dapat dikonfirmasi.",
      );
    }
  }

  await db.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: {
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
        points: true,
        redemption: true,
      },
    });
    if (!booking) throw new Error("Reservasi tidak ditemukan.");
    if (booking.status === BookingStatus.EXPIRED) {
      throw new Error(
        "Waktu HOLD sudah berakhir dan tidak dapat dikonfirmasi.",
      );
    }
    if (
      booking.status !== BookingStatus.HOLD &&
      booking.status !== BookingStatus.CONFIRMED &&
      booking.status !== BookingStatus.COMPLETED
    ) {
      throw new Error("Status reservasi tidak dapat diubah.");
    }
    if (input.status === "CONFIRMED" && booking.status !== BookingStatus.HOLD) {
      throw new Error("Hanya reservasi HOLD yang dapat dikonfirmasi.");
    }
    if (input.status === "CONFIRMED" && booking.paidTotal < booking.total) {
      throw new Error(
        "Reservasi belum lunas. Catat pelunasan pembayaran terlebih dahulu sebelum konfirmasi.",
      );
    }
    if (input.status === "CANCELLED") {
      const hasPaid =
        booking.paidTotal > 0 ||
        booking.payments.some((p) => p.status === PaymentStatus.PAID);
      if (hasPaid) {
        throw new Error(
          "Booking yang sudah memiliki pembayaran hanya dapat dibatalkan melalui jalur Refund di halaman Detail reservasi.",
        );
      }
    }
    if (
      input.status === "COMPLETED" &&
      booking.status !== BookingStatus.CONFIRMED
    ) {
      throw new Error("Hanya reservasi CONFIRMED yang dapat diselesaikan.");
    }

    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: input.status,
        ...(input.status === "CONFIRMED"
          ? { confirmedById: input.adminId }
          : {}),
      },
    });

    if (input.status === "CONFIRMED" && booking.payments[0]) {
      await tx.payment.update({
        where: { id: booking.payments[0].id },
        data: {
          status: PaymentStatus.PAID,
          paidAt: booking.payments[0].paidAt ?? new Date(),
          confirmedById: input.adminId,
        },
      });
    }

    // Pemberian poin member dilakukan saat lunas (CONFIRMED), bukan COMPLETED
    if (input.status === "CONFIRMED" && booking.userId) {
      const existingPositivePoints = booking.points.some((p) => p.delta > 0);
      if (!existingPositivePoints) {
        const pointsSetting = await tx.systemSetting.findUnique({
          where: { key: "points_multiplier_idr" },
          select: { value: true },
        });
        const multiplier = parseInt(pointsSetting?.value ?? "1000", 10) || 1000;
        const pointsEarned = Math.floor(booking.total / multiplier);

        if (pointsEarned > 0) {
          await tx.pointLedger.create({
            data: {
              userId: booking.userId,
              bookingId: booking.id,
              delta: pointsEarned,
              reason: PointReason.BOOKING_CONFIRMED,
              note: `Poin reward pelunasan reservasi ${booking.code}`,
            },
          });
        }
      }
    }

    if (input.status === "CANCELLED") {
      await tx.bookingRoom.updateMany({
        where: { bookingId: booking.id },
        data: { isActive: false },
      });

      if (booking.redemptionId) {
        const existingRedemption = await tx.voucherRedemption.findUnique({
          where: { id: booking.redemptionId },
          select: { id: true, expiresAt: true },
        });

        await tx.booking.update({
          where: { id: booking.id },
          data: { redemptionId: null },
        });

        if (existingRedemption) {
          const isExpired =
            existingRedemption.expiresAt !== null &&
            existingRedemption.expiresAt.getTime() <= Date.now();
          await tx.voucherRedemption.update({
            where: { id: existingRedemption.id },
            data: {
              status: isExpired ? "EXPIRED" : "ACTIVE",
              usedAt: null,
            },
          });
        }

        if (booking.userId) {
          const voucherPoints = booking.points
            .filter(
              (p) => p.redemptionId === booking.redemptionId && p.delta < 0,
            )
            .reduce((sum, p) => sum + p.delta, 0);

          if (voucherPoints !== 0) {
            await tx.pointLedger.create({
              data: {
                userId: booking.userId,
                redemptionId: booking.redemptionId,
                delta: -voucherPoints,
                reason: "ADJUSTMENT",
                note: `Pembatalan penggunaan voucher pada reservasi ${booking.code}`,
              },
            });
          }
        }
      }

      if (
        booking.payments[0] &&
        booking.payments[0].status === PaymentStatus.PENDING
      ) {
        await tx.payment.update({
          where: { id: booking.payments[0].id },
          data: { status: PaymentStatus.FAILED },
        });
      }
    }

    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        actorId: input.adminId,
        type:
          input.status === "CONFIRMED"
            ? BookingEventType.CONFIRMED
            : input.status === "CANCELLED"
              ? BookingEventType.CANCELLED
              : BookingEventType.COMPLETED,
        note:
          input.status === "CONFIRMED"
            ? "Pembayaran dikonfirmasi admin"
            : input.status === "CANCELLED"
              ? "Reservasi dibatalkan admin"
              : "Reservasi telah diselesaikan",
      },
    });
  });
}

export async function refundBookingService(input: {
  bookingId: string;
  adminId: string;
  reason: string;
  now?: Date;
}) {
  await db.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: {
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
        points: true,
      },
    });
    if (!booking) throw new Error("Reservasi tidak ditemukan.");

    const hasPaid =
      booking.paidTotal > 0 ||
      booking.payments.some((p) => p.status === PaymentStatus.PAID);

    if (booking.status === BookingStatus.CONFIRMED) {
      const hMinusOne = canModifyOrRefundConfirmedBooking(
        booking.startsAt,
        input.now ?? new Date(),
      );
      if (!hMinusOne.allowed) {
        throw new Error(hMinusOne.reason);
      }
    } else if (booking.status === BookingStatus.HOLD) {
      if (!hasPaid) {
        throw new Error(
          "Booking HOLD tanpa pembayaran tidak memerlukan refund; gunakan tombol Batal.",
        );
      }
    } else {
      throw new Error(
        "Refund hanya berlaku untuk reservasi CONFIRMED atau HOLD yang sudah memiliki pembayaran.",
      );
    }

    const refundAmount =
      booking.paidTotal > 0
        ? booking.paidTotal
        : (booking.payments[0]?.amount ?? booking.total);

    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: BookingStatus.CANCELLED,
        refundedAt: new Date(),
        refundAmount,
        refundReason: input.reason,
      },
    });

    await tx.bookingRoom.updateMany({
      where: { bookingId: booking.id },
      data: { isActive: false },
    });

    if (booking.payments[0]) {
      await tx.payment.update({
        where: { id: booking.payments[0].id },
        data: { status: PaymentStatus.REFUNDED },
      });
    }

    if (booking.userId && booking.points.length > 0) {
      const totalPositive = booking.points
        .filter((p) => p.delta > 0)
        .reduce((sum, p) => sum + p.delta, 0);
      const totalNegativeBooking = booking.points
        .filter((p) => p.delta < 0 && p.bookingId === booking.id)
        .reduce((sum, p) => sum + p.delta, 0);
      const netToReverse = totalPositive + totalNegativeBooking;
      if (netToReverse > 0) {
        await tx.pointLedger.create({
          data: {
            userId: booking.userId,
            bookingId: booking.id,
            delta: -netToReverse,
            reason: "ADJUSTMENT",
            note: `Penarikan poin akibat refund reservasi ${booking.code}`,
          },
        });
      }
    }

    if (booking.redemptionId) {
      const existingRedemption = await tx.voucherRedemption.findUnique({
        where: { id: booking.redemptionId },
        select: { id: true, expiresAt: true },
      });
      await tx.booking.update({
        where: { id: booking.id },
        data: { redemptionId: null },
      });
      if (existingRedemption) {
        const isExpired =
          existingRedemption.expiresAt !== null &&
          existingRedemption.expiresAt.getTime() <= Date.now();
        await tx.voucherRedemption.update({
          where: { id: existingRedemption.id },
          data: {
            status: isExpired ? "EXPIRED" : "ACTIVE",
            usedAt: null,
          },
        });
      }
    }

    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        actorId: input.adminId,
        type: BookingEventType.REFUNDED,
        note: `Refund penuh ${formatRupiah(refundAmount)} dicatat admin. Alasan: ${input.reason}`,
      },
    });
  });
}
