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

export async function reverseBookingPaymentService(input: {
  bookingId: string;
  paymentId: string;
  amount: number;
  reason: string;
  adminId: string;
}) {
  const reason = input.reason.trim();
  if (reason.length < 3) {
    throw new Error("Alasan koreksi/pembalik minimal 3 karakter.");
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error("Nominal pembalik harus bilangan bulat lebih dari 0.");
  }

  return db.$transaction(async (tx) => {
    // Kunci baris Booking untuk mencegah race condition / klik ganda
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Booking"
      WHERE id = ${input.bookingId}
      FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new Error("Reservasi tidak ditemukan.");
    }

    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: {
        payments: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!booking) throw new Error("Reservasi tidak ditemukan.");

    if (
      booking.status === BookingStatus.CANCELLED ||
      booking.status === BookingStatus.EXPIRED ||
      booking.refundedAt !== null
    ) {
      throw new Error(
        "Entri pembalik tidak dapat dibuat untuk reservasi yang sudah dibatalkan, kedaluwarsa, atau di-refund.",
      );
    }

    const targetPayment = booking.payments.find(
      (p) => p.id === input.paymentId,
    );
    if (
      !targetPayment ||
      targetPayment.isReversal ||
      targetPayment.amount <= 0
    ) {
      throw new Error("Pembayaran asal tidak valid untuk dibalik.");
    }
    if (targetPayment.status === PaymentStatus.REFUNDED) {
      throw new Error("Pembayaran asal sudah di-refund.");
    }

    const existingReversals = booking.payments.filter(
      (p) => p.isReversal && p.reversedPaymentId === targetPayment.id,
    );
    const alreadyReversed = existingReversals.reduce(
      (sum, p) => sum + Math.abs(p.amount),
      0,
    );
    const remainingReversible = Math.max(
      0,
      targetPayment.amount - alreadyReversed,
    );

    if (input.amount > remainingReversible) {
      throw new Error(
        `Nominal melebihi sisa pembayaran yang dapat dibalik (${formatRupiah(remainingReversible)}).`,
      );
    }
    if (input.amount > booking.paidTotal) {
      throw new Error(
        `Nominal melebihi total terbayar bersih (${formatRupiah(booking.paidTotal)}).`,
      );
    }

    const newPaidTotal = Math.max(0, booking.paidTotal - input.amount);
    const revIndex = existingReversals.length + 1;
    const revInvoice = `${targetPayment.invoiceNumber}-REV-${revIndex}`;

    await tx.payment.create({
      data: {
        bookingId: booking.id,
        invoiceNumber: revInvoice,
        amount: -input.amount,
        method: targetPayment.method,
        status: PaymentStatus.PAID,
        isReversal: true,
        reversedPaymentId: targetPayment.id,
        note: reason,
        paidAt: new Date(),
        confirmedById: input.adminId,
      },
    });

    await tx.booking.update({
      where: { id: booking.id },
      data: { paidTotal: newPaidTotal },
    });

    // Jika CONFIRMED menjadi kurang bayar, status booking tetap CONFIRMED (hanya payment jadi PENDING agar ditandai Kurang Bayar)
    if (newPaidTotal < booking.total) {
      await tx.payment.update({
        where: { id: targetPayment.id },
        data: { status: PaymentStatus.PENDING },
      });
    }

    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        actorId: input.adminId,
        type: BookingEventType.PAYMENT_REVERSED,
        note: `Entri pembalik ${revInvoice} (-${formatRupiah(input.amount)}) dari ${targetPayment.invoiceNumber}. Alasan: ${reason}. Terbayar bersih: ${formatRupiah(newPaidTotal)}`,
      },
    });

    return { revInvoice, newPaidTotal };
  });
}

export async function updateWorkerShiftService(input: {
  shiftId: string;
  workerId: string;
  roomId: string | null;
  shiftName: string;
  startsAt: Date;
  endsAt: Date;
  notes: string | null;
}) {
  if (input.endsAt.getTime() <= input.startsAt.getTime()) {
    throw new Error("Jam selesai harus lebih besar dari jam mulai.");
  }

  return db.$transaction(async (tx) => {
    const existing = await tx.workerShift.findUnique({
      where: { id: input.shiftId },
      include: { _count: { select: { reports: true } } },
    });
    if (!existing) {
      throw new Error("Jadwal shift tidak ditemukan.");
    }

    const hasReports = existing._count.reports > 0;
    const coreChanged =
      existing.workerId !== input.workerId ||
      (existing.roomId ?? null) !== input.roomId ||
      existing.startsAt.getTime() !== input.startsAt.getTime() ||
      existing.endsAt.getTime() !== input.endsAt.getTime();

    if (hasReports && coreChanged) {
      throw new Error(
        "Shift yang sudah memiliki laporan monitoring tidak boleh diubah worker, ruangan, atau jamnya.",
      );
    }

    // Cek bentrok worker (kecuali shift ini sendiri)
    const workerConflict = await tx.workerShift.findFirst({
      where: {
        id: { not: input.shiftId },
        workerId: input.workerId,
        startsAt: { lt: input.endsAt },
        endsAt: { gt: input.startsAt },
      },
      select: { id: true },
    });
    if (workerConflict) {
      throw new Error(
        "Worker sudah memiliki jadwal shift lain pada rentang waktu tersebut.",
      );
    }

    // Cek bentrok ruangan jika roomId dipilih (kecuali shift ini sendiri)
    if (input.roomId) {
      const roomConflict = await tx.workerShift.findFirst({
        where: {
          id: { not: input.shiftId },
          roomId: input.roomId,
          startsAt: { lt: input.endsAt },
          endsAt: { gt: input.startsAt },
        },
        select: { id: true },
      });
      if (roomConflict) {
        throw new Error("Ruangan sudah memiliki jadwal shift pada waktu tsb.");
      }
    }

    const jakartaDate = new Date(input.startsAt.getTime() + 7 * 60 * 60 * 1000);
    const dayOfWeek = jakartaDate.getUTCDay() || 7;

    return tx.workerShift.update({
      where: { id: input.shiftId },
      data: {
        workerId: input.workerId,
        roomId: input.roomId,
        shiftName: input.shiftName,
        dayOfWeek,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        notes: input.notes,
      },
    });
  });
}
