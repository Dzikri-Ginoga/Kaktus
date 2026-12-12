"use server";

import { revalidatePath } from "next/cache";
import {
  BookingEventType,
  BookingStatus,
  FnbServiceMode,
  PaymentStatus,
  Role,
} from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isOverlapError } from "@/lib/prisma-errors";
import { validateRoomCombination } from "@/lib/room-rules";
import {
  calculateBookingTotals,
  resolveEffectiveBookingTotal,
  shouldPreserveStoredRoomSubtotal,
} from "@/lib/booking-pricing";
import {
  canModifyOrRefundConfirmedBooking,
  PAYMENT_METHODS,
} from "@/lib/booking-policy";
import { formatRupiah } from "@/lib/money";
import { formatJakartaTime } from "@/lib/time";
import {
  expireBookingIfDue,
  releaseExpiredHoldsForSlot,
} from "@/features/booking/services/hold-expiry";
import {
  refundBookingService,
  reverseBookingPaymentService,
} from "@/features/admin/services/booking-status-service";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.ADMIN) {
    throw new Error("Akses admin diperlukan.");
  }
  return session.user.id;
}

const extendHoldSchema = z.object({
  bookingId: z.string().min(1),
  extraMinutes: z.coerce.number().int().min(5).max(240),
});

export async function extendBookingHoldAction(
  input: z.input<typeof extendHoldSchema>,
) {
  const adminId = await requireAdmin();
  const parsed = extendHoldSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error:
        parsed.error.issues[0]?.message ?? "Durasi perpanjangan tidak valid.",
    };
  }

  try {
    await expireBookingIfDue(parsed.data.bookingId);

    const newExpiry = await db.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: parsed.data.bookingId },
      });
      if (!booking) throw new Error("Reservasi tidak ditemukan.");
      if (booking.status !== BookingStatus.HOLD) {
        throw new Error(
          "Hanya reservasi dengan status HOLD aktif yang dapat diperpanjang.",
        );
      }

      const now = new Date();
      const baseTime =
        booking.holdExpiresAt && booking.holdExpiresAt.getTime() > now.getTime()
          ? booking.holdExpiresAt
          : now;
      const extended = new Date(
        baseTime.getTime() + parsed.data.extraMinutes * 60 * 1000,
      );

      await tx.booking.update({
        where: { id: booking.id },
        data: { holdExpiresAt: extended },
      });

      await tx.bookingEvent.create({
        data: {
          bookingId: booking.id,
          actorId: adminId,
          type: BookingEventType.HOLD_EXTENDED,
          note: `HOLD diperpanjang ${parsed.data.extraMinutes} menit (hingga ${formatJakartaTime(extended)})`,
        },
      });

      return extended;
    });

    revalidatePath("/admin");
    revalidatePath("/admin/reservasi");
    revalidatePath(`/admin/reservasi/${parsed.data.bookingId}`);
    return { success: true as const, holdExpiresAt: newExpiry.toISOString() };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal memperpanjang waktu HOLD.",
    };
  }
}

const recordPaymentSchema = z.object({
  bookingId: z.string().min(1),
  method: z.enum(PAYMENT_METHODS),
  amount: z.coerce.number().int().positive("Nominal bayar harus lebih dari 0."),
  paidAt: z.string().min(1, "Waktu bayar wajib diisi."),
});

export async function recordBookingPaymentAction(
  input: z.input<typeof recordPaymentSchema>,
) {
  const adminId = await requireAdmin();
  const parsed = recordPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data pembayaran tidak valid.",
    };
  }

  const paidAtDate = new Date(parsed.data.paidAt);
  if (!Number.isFinite(paidAtDate.getTime())) {
    return {
      success: false as const,
      error: "Format waktu bayar tidak valid.",
    };
  }

  try {
    await expireBookingIfDue(parsed.data.bookingId);

    await db.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "Booking"
        WHERE id = ${parsed.data.bookingId}
        FOR UPDATE
      `;
      const booking = await tx.booking.findUnique({
        where: { id: parsed.data.bookingId },
        include: { payments: { orderBy: { createdAt: "asc" } } },
      });
      if (!booking) throw new Error("Reservasi tidak ditemukan.");
      if (
        booking.status === BookingStatus.EXPIRED ||
        booking.status === BookingStatus.CANCELLED
      ) {
        throw new Error(
          "Tidak dapat mencatat pembayaran untuk reservasi yang sudah kedaluwarsa atau dibatalkan.",
        );
      }

      const newPaidTotal = booking.paidTotal + parsed.data.amount;
      const isSettled = newPaidTotal >= booking.total;

      await tx.booking.update({
        where: { id: booking.id },
        data: { paidTotal: newPaidTotal },
      });

      const pendingPlaceholder = booking.payments.find(
        (p) => !p.isReversal && p.status === PaymentStatus.PENDING && !p.paidAt,
      );
      if (pendingPlaceholder) {
        await tx.payment.update({
          where: { id: pendingPlaceholder.id },
          data: {
            method: parsed.data.method,
            amount: parsed.data.amount,
            status: PaymentStatus.PAID,
            paidAt: paidAtDate,
            confirmedById: adminId,
          },
        });
      } else {
        const baseInv =
          booking.payments[0]?.invoiceNumber ??
          `INV-${booking.code}-${Date.now()}`;
        const paySeq = booking.payments.filter((p) => !p.isReversal).length + 1;
        await tx.payment.create({
          data: {
            bookingId: booking.id,
            invoiceNumber: `${baseInv}-P${paySeq}`,
            amount: parsed.data.amount,
            method: parsed.data.method,
            status: PaymentStatus.PAID,
            paidAt: paidAtDate,
            confirmedById: adminId,
          },
        });
      }

      if (isSettled) {
        await tx.payment.updateMany({
          where: {
            bookingId: booking.id,
            isReversal: false,
            status: PaymentStatus.PENDING,
          },
          data: { status: PaymentStatus.PAID },
        });
      }

      await tx.bookingEvent.create({
        data: {
          bookingId: booking.id,
          actorId: adminId,
          type: BookingEventType.PAYMENT_RECORDED,
          note: `Pembayaran dicatat: ${parsed.data.method} sebesar ${formatRupiah(parsed.data.amount)} (Total terbayar: ${formatRupiah(newPaidTotal)} / ${formatRupiah(booking.total)})`,
        },
      });
    });

    revalidatePath("/admin");
    revalidatePath("/admin/reservasi");
    revalidatePath(`/admin/reservasi/${parsed.data.bookingId}`);
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal mencatat pembayaran.",
    };
  }
}

const updateBookingDetailSchema = z.object({
  bookingId: z.string().min(1),
  roomIds: z.array(z.string().min(1)).min(1, "Pilih minimal 1 ruangan."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  guestCount: z.coerce.number().int().min(1).max(200).nullable().optional(),
  addons: z
    .array(
      z.object({
        addonId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(20),
      }),
    )
    .default([]),
  fnbPackages: z
    .array(
      z.object({
        fnbPackageId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(200),
      }),
    )
    .default([]),
  manualFnbItems: z
    .array(
      z.object({
        itemName: z.string().trim().min(1).max(120),
        unitPrice: z.coerce.number().int().nonnegative(),
        quantity: z.coerce.number().int().min(1).max(200),
        notes: z.string().trim().max(300).optional(),
      }),
    )
    .default([]),
  fnbServiceMode: z.enum(["NONE", "QR_TABLE", "FULL_SERVICE"]).default("NONE"),
  manualTotal: z.coerce.number().int().nonnegative().nullable().optional(),
  manualTotalReason: z.string().trim().max(300).nullable().optional(),
  notes: z.string().max(1000).optional(),
});

export async function updateAdminBookingDetailAction(
  input: z.input<typeof updateBookingDetailSchema>,
) {
  const adminId = await requireAdmin();
  const parsed = updateBookingDetailSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data perubahan tidak valid.",
    };
  }

  const data = parsed.data;
  const startsAt = new Date(`${data.date}T${data.startTime}:00+07:00`);
  const endsAt = new Date(`${data.date}T${data.endTime}:00+07:00`);
  if (
    !Number.isFinite(startsAt.getTime()) ||
    !Number.isFinite(endsAt.getTime()) ||
    endsAt <= startsAt
  ) {
    return {
      success: false as const,
      error: "Jam selesai harus lebih besar dari jam mulai.",
    };
  }

  const durationHours =
    (endsAt.getTime() - startsAt.getTime()) / (60 * 60 * 1000);
  const uniqueRoomIds = Array.from(new Set(data.roomIds));

  try {
    await expireBookingIfDue(data.bookingId);

    await db.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: data.bookingId },
        include: {
          rooms: { include: { room: true } },
          addons: { include: { addon: true } },
          fnbItems: true,
          payments: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      });
      if (!booking) throw new Error("Reservasi tidak ditemukan.");
      if (
        booking.status === BookingStatus.EXPIRED ||
        booking.status === BookingStatus.CANCELLED ||
        booking.status === BookingStatus.COMPLETED
      ) {
        throw new Error(
          "Reservasi yang sudah kedaluwarsa, dibatalkan, atau selesai tidak dapat diedit.",
        );
      }

      // Cek batas H-1 (23:59 WIB sehari sebelum pemakaian) untuk reservasi CONFIRMED
      if (booking.status === BookingStatus.CONFIRMED) {
        const hMinusOne = canModifyOrRefundConfirmedBooking(booking.startsAt);
        if (!hMinusOne.allowed) {
          throw new Error(hMinusOne.reason);
        }
      }

      // Lock ruangan lama dan baru secara berurutan agar aman dari race condition
      const allLockRoomIds = Array.from(
        new Set([...uniqueRoomIds, ...booking.rooms.map((r) => r.roomId)]),
      ).sort();
      if (allLockRoomIds.length > 0) {
        await tx.$queryRaw`
          SELECT id FROM "Room"
          WHERE id = ANY(${allLockRoomIds}::text[])
          ORDER BY id
          FOR UPDATE
        `;
      }

      const oldRoomMap = new Map(booking.rooms.map((r) => [r.roomId, r]));
      const rooms = await tx.room.findMany({
        where: { id: { in: uniqueRoomIds }, isBookable: true },
      });
      if (rooms.length !== uniqueRoomIds.length) {
        throw new Error("Sebagian ruangan tidak ditemukan.");
      }
      // Ruangan nonaktif hanya boleh dipertahankan jika sudah ada di booking lama
      const newlyAddedInactiveRoom = rooms.find(
        (r) => !r.isActive && !oldRoomMap.has(r.id),
      );
      if (newlyAddedInactiveRoom) {
        throw new Error(
          `Ruangan "${newlyAddedInactiveRoom.name}" sedang nonaktif dan tidak dapat ditambahkan.`,
        );
      }

      const comboCheck = validateRoomCombination(rooms.map((r) => r.slug));
      if (!comboCheck.valid) {
        throw new Error(comboCheck.error ?? "Kombinasi ruangan tidak valid.");
      }

      if (data.guestCount) {
        const totalCapacity = rooms.reduce(
          (sum, r) => sum + (r.maxGuestCount || r.capacity),
          0,
        );
        if (data.guestCount > totalCapacity) {
          throw new Error(`Kapasitas maksimal ruangan ${totalCapacity} orang.`);
        }
      }

      await releaseExpiredHoldsForSlot(tx, uniqueRoomIds, startsAt, endsAt);

      const conflicts = await tx.bookingRoom.findMany({
        where: {
          roomId: { in: uniqueRoomIds },
          bookingId: { not: booking.id },
          isActive: true,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
          booking: {
            OR: [
              { status: BookingStatus.CONFIRMED },
              { status: BookingStatus.HOLD, holdExpiresAt: { gt: new Date() } },
            ],
          },
        },
        include: { room: { select: { name: true } } },
      });
      if (conflicts.length > 0) {
        const names = conflicts.map((c) => c.room.name).join(", ");
        throw new Error(
          `Jadwal bentrok dengan reservasi lain pada ruangan: ${names}.`,
        );
      }

      // Add-on dari DB (pertahankan snapshot unitPrice & izinkan item nonaktif yang sudah ada)
      const oldAddonMap = new Map(booking.addons.map((a) => [a.addonId, a]));
      const addonMap = new Map<string, number>();
      for (const a of data.addons) {
        addonMap.set(a.addonId, (addonMap.get(a.addonId) ?? 0) + a.quantity);
      }
      const dbAddons =
        addonMap.size > 0
          ? await tx.addon.findMany({
              where: {
                id: { in: Array.from(addonMap.keys()) },
              },
            })
          : [];
      const newlyAddedInactiveAddon = dbAddons.find(
        (a) => !a.isActive && !oldAddonMap.has(a.id),
      );
      if (newlyAddedInactiveAddon) {
        throw new Error(
          `Add-on "${newlyAddedInactiveAddon.name}" sedang nonaktif dan tidak dapat ditambahkan.`,
        );
      }

      // Paket F&B dari DB (pertahankan snapshot unitPrice & izinkan paket nonaktif yang sudah ada)
      const oldPkgMap = new Map(
        booking.fnbItems
          .filter((f) => Boolean(f.fnbPackageId))
          .map((f) => [f.fnbPackageId!, f]),
      );
      const pkgMap = new Map<string, number>();
      for (const p of data.fnbPackages) {
        pkgMap.set(
          p.fnbPackageId,
          (pkgMap.get(p.fnbPackageId) ?? 0) + p.quantity,
        );
      }
      const dbFnbPackages =
        pkgMap.size > 0
          ? await tx.fnbPackage.findMany({
              where: {
                id: { in: Array.from(pkgMap.keys()) },
              },
            })
          : [];
      if (dbFnbPackages.length !== pkgMap.size) {
        throw new Error("Sebagian paket F&B tidak ditemukan.");
      }
      const newlyAddedInactivePkg = dbFnbPackages.find(
        (pkg) => !pkg.isActive && !oldPkgMap.has(pkg.id),
      );
      if (newlyAddedInactivePkg) {
        throw new Error(
          `Paket F&B "${newlyAddedInactivePkg.name}" sedang nonaktif dan tidak dapat ditambahkan.`,
        );
      }

      const fnbItemsCreate = [
        ...dbFnbPackages.map((pkg) => {
          const existing = oldPkgMap.get(pkg.id);
          return {
            fnbPackageId: pkg.id,
            itemName: existing?.itemName ?? pkg.name,
            unitPrice: existing?.unitPrice ?? pkg.pricePerPerson,
            quantity: pkgMap.get(pkg.id) || 1,
            notes: existing?.notes ?? pkg.menuNotes ?? null,
          };
        }),
        ...data.manualFnbItems.map((m) => ({
          fnbPackageId: null,
          itemName: m.itemName,
          unitPrice: m.unitPrice,
          quantity: m.quantity,
          notes: m.notes || null,
        })),
      ];

      const roomRates = rooms.map((r) => ({
        room: r,
        hourlyRate: oldRoomMap.get(r.id)?.hourlyRate ?? r.hourlyRate,
      }));
      const preserveRoomSubtotal = shouldPreserveStoredRoomSubtotal({
        oldRoomIds: booking.rooms.map((r) => r.roomId),
        newRoomIds: uniqueRoomIds,
        oldStartsAt: booking.startsAt,
        newStartsAt: startsAt,
        oldEndsAt: booking.endsAt,
        newEndsAt: endsAt,
      });
      const roomSubtotal = preserveRoomSubtotal
        ? booking.roomSubtotal
        : Math.round(
            roomRates.reduce((sum, item) => sum + item.hourlyRate, 0) *
              durationHours,
          );
      const addonRates = dbAddons.map((a) => ({
        addon: a,
        unitPrice: oldAddonMap.get(a.id)?.unitPrice ?? a.price,
      }));
      const addonSubtotal = addonRates.reduce(
        (sum, item) =>
          sum + item.unitPrice * (addonMap.get(item.addon.id) || 1),
        0,
      );

      const totals = calculateBookingTotals({
        roomSubtotal,
        addonSubtotal,
        fnbItems: fnbItemsCreate,
        fnbServiceMode: data.fnbServiceMode as FnbServiceMode,
        discount: booking.discount,
      });
      const resolvedTotal = resolveEffectiveBookingTotal({
        autoTotal: totals.total,
        manualTotal: data.manualTotal,
        manualTotalReason: data.manualTotalReason,
      });

      // Catat ringkasan perubahan untuk audit trail
      const changes: string[] = [];
      const oldRoomNames = booking.rooms
        .map((r) => r.room.name)
        .sort()
        .join(", ");
      const newRoomNames = rooms
        .map((r) => r.name)
        .sort()
        .join(", ");
      if (oldRoomNames !== newRoomNames) {
        changes.push(`Ruangan: [${oldRoomNames}] -> [${newRoomNames}]`);
      }
      if (
        booking.startsAt.getTime() !== startsAt.getTime() ||
        booking.endsAt.getTime() !== endsAt.getTime()
      ) {
        changes.push(
          `Jadwal: ${data.date} ${data.startTime}-${data.endTime} WIB`,
        );
      }
      if ((booking.guestCount ?? null) !== (data.guestCount ?? null)) {
        changes.push(
          `Jumlah orang: ${booking.guestCount ?? "-"} -> ${data.guestCount ?? "-"}`,
        );
      }
      if (
        booking.fnbSubtotal !== totals.fnbSubtotal ||
        booking.fnbServiceMode !== data.fnbServiceMode
      ) {
        changes.push(
          `F&B: ${formatRupiah(booking.fnbSubtotal)} -> ${formatRupiah(totals.fnbSubtotal)} (Service ${totals.serviceChargePercent}%)`,
        );
      }
      if (booking.addonSubtotal !== totals.addonSubtotal) {
        changes.push(
          `Add-on: ${formatRupiah(booking.addonSubtotal)} -> ${formatRupiah(totals.addonSubtotal)}`,
        );
      }
      if ((booking.notes ?? "") !== (data.notes ?? "")) {
        changes.push("Catatan diperbarui");
      }
      if (booking.total !== resolvedTotal.total) {
        changes.push(
          `Total: ${formatRupiah(booking.total)} -> ${formatRupiah(resolvedTotal.total)}`,
        );
      }
      if (resolvedTotal.manualTotal !== null) {
        changes.push(
          `Total manual (${formatRupiah(resolvedTotal.manualTotal)}): ${resolvedTotal.manualTotalReason}`,
        );
      } else if (booking.manualTotal !== null) {
        changes.push("Kembali ke hitungan total otomatis");
      }

      // Ganti BookingRoom, BookingAddon, BookingFnbItem secara atomik
      await tx.bookingRoom.deleteMany({ where: { bookingId: booking.id } });
      await tx.bookingAddon.deleteMany({ where: { bookingId: booking.id } });
      await tx.bookingFnbItem.deleteMany({ where: { bookingId: booking.id } });

      await tx.booking.update({
        where: { id: booking.id },
        data: {
          date: new Date(`${data.date}T00:00:00Z`),
          startsAt,
          endsAt,
          guestCount: data.guestCount ?? null,
          roomSubtotal: totals.roomSubtotal,
          addonSubtotal: totals.addonSubtotal,
          fnbSubtotal: totals.fnbSubtotal,
          serviceCharge: totals.serviceCharge,
          fnbServiceMode: data.fnbServiceMode as FnbServiceMode,
          discount: totals.discount,
          total: resolvedTotal.total,
          manualTotal: resolvedTotal.manualTotal,
          manualTotalReason: resolvedTotal.manualTotalReason,
          notes: data.notes ?? null,
          rooms: {
            create: roomRates.map(({ room: r, hourlyRate }) => ({
              roomId: r.id,
              hourlyRate,
              startsAt,
              endsAt,
              isActive: true,
            })),
          },
          addons: {
            create: addonRates.map(({ addon: a, unitPrice }) => ({
              addonId: a.id,
              quantity: addonMap.get(a.id) || 1,
              unitPrice,
            })),
          },
          fnbItems: {
            create: fnbItemsCreate,
          },
        },
      });

      // Jika status sudah CONFIRMED dan total naik sehingga kurang bayar, status payment jadi PENDING sampai dilunasi
      if (booking.payments[0] && booking.paidTotal > 0) {
        await tx.payment.update({
          where: { id: booking.payments[0].id },
          data: {
            status:
              booking.paidTotal >= resolvedTotal.total
                ? PaymentStatus.PAID
                : PaymentStatus.PENDING,
          },
        });
      }

      await tx.bookingEvent.create({
        data: {
          bookingId: booking.id,
          actorId: adminId,
          type: BookingEventType.DATA_MODIFIED,
          note:
            changes.length > 0
              ? `Edit admin: ${changes.join("; ")}`
              : "Detail reservasi disimpan ulang oleh admin",
        },
      });
    });

    revalidatePath("/admin");
    revalidatePath("/admin/reservasi");
    revalidatePath(`/admin/reservasi/${data.bookingId}`);
    return { success: true as const };
  } catch (error) {
    if (isOverlapError(error)) {
      return {
        success: false as const,
        error: "Jadwal bentrok dengan reservasi lain pada ruangan tersebut.",
      };
    }
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal menyimpan perubahan.",
    };
  }
}

const refundSchema = z.object({
  bookingId: z.string().min(1),
  reason: z.string().trim().min(3, "Alasan refund wajib diisi.").max(300),
});

export async function refundConfirmedBookingAction(
  input: z.input<typeof refundSchema>,
) {
  const adminId = await requireAdmin();
  const parsed = refundSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data refund tidak valid.",
    };
  }

  try {
    await refundBookingService({
      bookingId: parsed.data.bookingId,
      adminId,
      reason: parsed.data.reason,
    });

    revalidatePath("/admin");
    revalidatePath("/admin/reservasi");
    revalidatePath(`/admin/reservasi/${parsed.data.bookingId}`);
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Proses refund gagal.",
    };
  }
}

const reversePaymentSchema = z.object({
  bookingId: z.string().min(1),
  paymentId: z.string().min(1),
  amount: z.coerce.number().int().positive("Nominal pembalik harus > 0."),
  reason: z.string().trim().min(3, "Alasan koreksi wajib diisi.").max(300),
});

export async function reverseBookingPaymentAction(
  input: z.input<typeof reversePaymentSchema>,
) {
  const adminId = await requireAdmin();
  const parsed = reversePaymentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error:
        parsed.error.issues[0]?.message ?? "Data entri pembalik tidak valid.",
    };
  }

  try {
    const res = await reverseBookingPaymentService({
      bookingId: parsed.data.bookingId,
      paymentId: parsed.data.paymentId,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      adminId,
    });
    revalidatePath("/admin");
    revalidatePath("/admin/reservasi");
    revalidatePath("/admin/transaksi");
    revalidatePath("/admin/analytics");
    revalidatePath(`/admin/reservasi/${parsed.data.bookingId}`);
    return { success: true as const, ...res };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal membuat entri pembalik.",
    };
  }
}
