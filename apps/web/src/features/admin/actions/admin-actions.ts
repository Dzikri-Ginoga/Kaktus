"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "crypto";
import { hash } from "bcryptjs";
import {
  BookingEventType,
  BookingStatus,
  ChainStatus,
  FnbServiceMode,
  MonitoringChainEventType,
  PaymentStatus,
  PointReason,
  RedemptionStatus,
  Role,
} from "@prisma/client";
import { z } from "zod";
import { generateBookingCode, generateInvoiceNumber } from "@/lib/booking-code";
import { isOverlapError } from "@/lib/prisma-errors";
import { validateRoomCombination } from "@/lib/room-rules";
import {
  calculateBookingTotals,
  resolveEffectiveBookingTotal,
} from "@/lib/booking-pricing";
import { PAYMENT_METHODS } from "@/lib/booking-policy";
import { getPhoneLookupCandidates, sanitizePhoneInput } from "@/lib/phone";
import { getPointsMultiplierIdr } from "@/lib/system-settings";
import { getJakartaDateCompact } from "@/lib/time";
import { releaseExpiredHoldsForSlot } from "@/features/booking/services/hold-expiry";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { reviewVoucherRecommendation } from "@/features/admin/services/voucher-review";
import {
  updateBookingStatusService,
  updateWorkerShiftService,
} from "@/features/admin/services/booking-status-service";

const statusSchema = z.object({
  bookingId: z.string().min(1),
  status: z.enum(["CONFIRMED", "CANCELLED", "COMPLETED"]),
});

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.ADMIN)
    throw new Error("Akses admin diperlukan.");
  return session.user.id;
}

const createWorkerShiftSchema = z.object({
  workerId: z.string().trim().min(1, "Worker wajib dipilih."),
  roomId: z.string().trim().min(1).nullable().optional(),
  shiftName: z.string().trim().min(1, "Nama shift wajib diisi.").max(80),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  notes: z.string().trim().max(500).optional(),
});

export async function createWorkerShiftAction(input: {
  workerId: string;
  roomId?: string | null;
  shiftName: string;
  startsAt: Date;
  endsAt: Date;
  notes?: string;
}) {
  await requireAdmin();
  const parsed = createWorkerShiftSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data shift tidak valid.",
    };
  }

  const data = parsed.data;
  if (data.startsAt >= data.endsAt) {
    return {
      success: false as const,
      error: "Jam selesai harus lebih besar dari jam mulai.",
    };
  }

  try {
    const shift = await db.$transaction(async (tx) => {
      const workerConflict = await tx.workerShift.findFirst({
        where: {
          workerId: data.workerId,
          startsAt: { lt: data.endsAt },
          endsAt: { gt: data.startsAt },
        },
        select: { shiftName: true },
      });
      if (workerConflict) {
        throw new Error(
          `Worker sudah memiliki jadwal (${workerConflict.shiftName}) pada waktu tersebut.`,
        );
      }

      if (data.roomId) {
        const overlapping = await tx.workerShift.findFirst({
          where: {
            roomId: data.roomId,
            startsAt: { lt: data.endsAt },
            endsAt: { gt: data.startsAt },
          },
          select: { shiftName: true },
        });
        if (overlapping) {
          throw new Error(
            `Shift bentrok dengan jadwal ${overlapping.shiftName}.`,
          );
        }
      }
      return await tx.workerShift.create({
        data: {
          workerId: data.workerId,
          roomId: data.roomId || null,
          shiftName: data.shiftName,
          startsAt: data.startsAt,
          endsAt: data.endsAt,
          notes: data.notes,
        },
      });
    });
    revalidatePath("/admin/jadwal");
    revalidatePath("/admin/worker");
    revalidatePath("/worker/jadwal");
    return { success: true as const, shift };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Shift gagal dibuat.",
    };
  }
}

const updateWorkerShiftSchema = createWorkerShiftSchema.extend({
  shiftId: z.string().trim().min(1),
});

export async function updateWorkerShiftAction(
  input: z.input<typeof updateWorkerShiftSchema>,
) {
  await requireAdmin();
  const parsed = updateWorkerShiftSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data shift tidak valid.",
    };
  }

  try {
    const shift = await updateWorkerShiftService({
      shiftId: parsed.data.shiftId,
      workerId: parsed.data.workerId,
      roomId: parsed.data.roomId || null,
      shiftName: parsed.data.shiftName,
      startsAt: parsed.data.startsAt,
      endsAt: parsed.data.endsAt,
      notes: parsed.data.notes ?? null,
    });
    revalidatePath("/admin/jadwal");
    revalidatePath("/admin/worker");
    revalidatePath("/worker/jadwal");
    return { success: true as const, shift };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal memperbarui shift.",
    };
  }
}

export async function deleteWorkerShiftAction(shiftId: string) {
  await requireAdmin();
  const parsed = z.string().trim().min(1).safeParse(shiftId);
  if (!parsed.success) {
    return { success: false as const, error: "ID shift tidak valid." };
  }

  try {
    const existing = await db.workerShift.findUnique({
      where: { id: parsed.data },
      select: { id: true, _count: { select: { reports: true } } },
    });
    if (!existing) {
      return {
        success: false as const,
        error: "Jadwal shift tidak ditemukan.",
      };
    }
    if (existing._count.reports > 0) {
      return {
        success: false as const,
        error:
          "Shift tidak bisa dihapus karena sudah memiliki laporan monitoring.",
      };
    }

    await db.workerShift.delete({ where: { id: parsed.data } });
    revalidatePath("/admin/jadwal");
    revalidatePath("/admin/worker");
    revalidatePath("/worker/jadwal");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal menghapus shift.",
    };
  }
}

export async function updateBookingStatusAction(input: {
  bookingId: string;
  status: "CONFIRMED" | "CANCELLED" | "COMPLETED";
}) {
  const adminId = await requireAdmin();
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success)
    return {
      success: false as const,
      error: "Data perubahan status tidak valid.",
    };

  try {
    await updateBookingStatusService({
      bookingId: parsed.data.bookingId,
      status: parsed.data.status,
      adminId,
    });
    revalidatePath("/admin");
    revalidatePath("/admin/reservasi");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Perubahan reservasi gagal.",
    };
  }
}

const manualBookingSchema = z.object({
  guestName: z.string().trim().min(2).max(100),
  guestPhone: z.string().trim().min(9).max(20),
  guestEmail: z.union([z.literal(""), z.string().email()]).optional(),
  guestCount: z.coerce.number().int().min(1).max(100).optional(),
  roomIds: z.array(z.string().min(1)).min(1, "Pilih minimal 1 ruangan."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startsAt: z.string().regex(/^\d{2}:\d{2}$/),
  endsAt: z.string().regex(/^\d{2}:\d{2}$/),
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
  paymentMethod: z.enum(PAYMENT_METHODS),
  paidAt: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export async function createManualBookingAction(
  input: z.input<typeof manualBookingSchema>,
) {
  const adminId = await requireAdmin();
  const parsed = manualBookingSchema.safeParse(input);
  if (!parsed.success)
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data booking tidak valid.",
    };
  const data = parsed.data;
  const startsAt = new Date(`${data.date}T${data.startsAt}:00+07:00`);
  const endsAt = new Date(`${data.date}T${data.endsAt}:00+07:00`);
  if (
    !Number.isFinite(startsAt.getTime()) ||
    !Number.isFinite(endsAt.getTime()) ||
    endsAt <= startsAt ||
    startsAt <= new Date()
  ) {
    return {
      success: false as const,
      error:
        "Rentang waktu booking tidak valid (jam selesai harus lebih besar dari jam mulai dan belum lewat).",
    };
  }

  const paidAtDate = data.paidAt ? new Date(data.paidAt) : new Date();
  if (!Number.isFinite(paidAtDate.getTime())) {
    return {
      success: false as const,
      error: "Waktu pembayaran tidak valid.",
    };
  }

  const uniqueRoomIds = Array.from(new Set(data.roomIds));
  const durationHours =
    (endsAt.getTime() - startsAt.getTime()) / (60 * 60 * 1000);

  try {
    const booking = await db.$transaction(async (tx) => {
      const sortedRoomIds = [...uniqueRoomIds].sort();
      await tx.$queryRaw`
        SELECT id FROM "Room"
        WHERE id = ANY(${sortedRoomIds}::text[])
        ORDER BY id
        FOR UPDATE
      `;

      const rooms = await tx.room.findMany({
        where: { id: { in: uniqueRoomIds }, isActive: true, isBookable: true },
      });
      if (rooms.length !== uniqueRoomIds.length) {
        throw new Error("Sebagian ruangan tidak tersedia atau tidak aktif.");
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
      const overlap = await tx.bookingRoom.findFirst({
        where: {
          roomId: { in: uniqueRoomIds },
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
      if (overlap)
        throw new Error(
          `Ruangan (${overlap.room.name}) sudah memiliki reservasi pada waktu tersebut.`,
        );

      // Add-on dari DB
      const addonMap = new Map<string, number>();
      for (const a of data.addons) {
        addonMap.set(a.addonId, (addonMap.get(a.addonId) ?? 0) + a.quantity);
      }
      const dbAddons =
        addonMap.size > 0
          ? await tx.addon.findMany({
              where: {
                id: { in: Array.from(addonMap.keys()) },
                isActive: true,
              },
            })
          : [];

      // Paket F&B dari DB (harga otomatis dari DB)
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
                isActive: true,
              },
            })
          : [];
      if (dbFnbPackages.length !== pkgMap.size) {
        throw new Error("Sebagian paket F&B tidak ditemukan atau tidak aktif.");
      }

      const fnbItemsCreate = [
        ...dbFnbPackages.map((pkg) => ({
          fnbPackageId: pkg.id,
          itemName: pkg.name,
          unitPrice: pkg.pricePerPerson,
          quantity: pkgMap.get(pkg.id) || 1,
          notes: pkg.menuNotes ?? null,
        })),
        ...data.manualFnbItems.map((m) => ({
          fnbPackageId: null,
          itemName: m.itemName,
          unitPrice: m.unitPrice,
          quantity: m.quantity,
          notes: m.notes || null,
        })),
      ];

      const roomSubtotal = Math.round(
        rooms.reduce((sum, r) => sum + r.hourlyRate, 0) * durationHours,
      );
      const addonSubtotal = dbAddons.reduce(
        (sum, a) => sum + a.price * (addonMap.get(a.id) || 1),
        0,
      );

      const totals = calculateBookingTotals({
        roomSubtotal,
        addonSubtotal,
        fnbItems: fnbItemsCreate,
        fnbServiceMode: data.fnbServiceMode as FnbServiceMode,
        discount: 0,
      });
      const resolvedTotal = resolveEffectiveBookingTotal({
        autoTotal: totals.total,
        manualTotal: data.manualTotal,
        manualTotalReason: data.manualTotalReason,
      });

      const booking = await tx.booking.create({
        data: {
          code: generateBookingCode(5),
          guestName: data.guestName,
          guestPhone: data.guestPhone,
          guestEmail: data.guestEmail || null,
          guestCount: data.guestCount ?? null,
          date: new Date(`${data.date}T00:00:00Z`),
          startsAt,
          endsAt,
          status: BookingStatus.CONFIRMED,
          roomSubtotal: totals.roomSubtotal,
          addonSubtotal: totals.addonSubtotal,
          fnbSubtotal: totals.fnbSubtotal,
          serviceCharge: totals.serviceCharge,
          fnbServiceMode: data.fnbServiceMode as FnbServiceMode,
          discount: 0,
          total: resolvedTotal.total,
          manualTotal: resolvedTotal.manualTotal,
          manualTotalReason: resolvedTotal.manualTotalReason,
          paidTotal: resolvedTotal.total,
          notes: data.notes || "Booking offline oleh admin",
          confirmedById: adminId,
          rooms: {
            create: rooms.map((r) => ({
              roomId: r.id,
              hourlyRate: r.hourlyRate,
              startsAt,
              endsAt,
              isActive: true,
            })),
          },
          addons: {
            create: dbAddons.map((a) => ({
              addonId: a.id,
              quantity: addonMap.get(a.id) || 1,
              unitPrice: a.price,
            })),
          },
          fnbItems: {
            create: fnbItemsCreate,
          },
          payments: {
            create: {
              invoiceNumber: generateInvoiceNumber(new Date()),
              amount: resolvedTotal.total,
              method: data.paymentMethod,
              status: PaymentStatus.PAID,
              paidAt: paidAtDate,
              confirmedById: adminId,
            },
          },
          events: {
            create: {
              type: BookingEventType.CONFIRMED,
              actorId: adminId,
              note:
                resolvedTotal.manualTotal !== null
                  ? `Booking offline dibuat admin (${data.paymentMethod}). Total manual: ${resolvedTotal.manualTotalReason}`
                  : `Booking offline dibuat admin (${data.paymentMethod})`,
            },
          },
        },
      });
      return booking;
    });
    revalidatePath("/admin");
    revalidatePath("/admin/reservasi");
    return { success: true as const, code: booking.code };
  } catch (error) {
    if (isOverlapError(error)) {
      return {
        success: false as const,
        error: "Slot ruangan baru saja diambil. Pilih waktu/ruangan lain.",
      };
    }
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Booking manual gagal.",
    };
  }
}

const settingSchema = z.object({
  key: z.string().min(1).max(100),
  value: z.string().max(500),
});

export async function updateSystemSettingAction(input: {
  key: string;
  value: string;
}) {
  await requireAdmin();
  const parsed = settingSchema.safeParse(input);
  if (!parsed.success)
    return { success: false as const, error: "Pengaturan tidak valid." };
  const trimmedValue = parsed.data.value.trim();
  if (parsed.data.key === "hold_duration_minutes") {
    const minutes = Number(trimmedValue);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 1440) {
      return {
        success: false as const,
        error:
          "Durasi penahanan slot harus bilangan bulat antara 5 hingga 1440 menit.",
      };
    }
  } else if (parsed.data.key === "points_multiplier_idr") {
    const multiplier = Number(trimmedValue);
    if (!Number.isInteger(multiplier) || multiplier < 100) {
      return {
        success: false as const,
        error: "Kelipatan rupiah per 1 poin harus bilangan bulat minimal 100.",
      };
    }
  } else if (parsed.data.key === "admin_whatsapp_number") {
    const digits = trimmedValue.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 16) {
      return {
        success: false as const,
        error: "Nomor WhatsApp admin harus berisi 9 hingga 16 digit.",
      };
    }
  } else if (parsed.data.key === "auto_cancel_expired_holds") {
    if (trimmedValue !== "true" && trimmedValue !== "false") {
      return {
        success: false as const,
        error: "Nilai harus berupa 'true' atau 'false'.",
      };
    }
  }
  try {
    await db.systemSetting.update({
      where: { key: parsed.data.key },
      data: { value: trimmedValue },
    });
    revalidatePath("/admin/pengaturan");
    revalidatePath("/reservasi");
    revalidatePath("/admin/kasir");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal menyimpan pengaturan.",
    };
  }
}

const saleSchema = z.object({
  customerName: z.string().trim().max(100).optional(),
  customerPhone: z.string().trim().max(20).optional(),
  paymentMethod: z.enum(["CASH", "DEBIT", "QRIS", "TRANSFER"]),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(100),
      }),
    )
    .min(1)
    .max(100),
});

export async function createSaleAction(input: z.input<typeof saleSchema>) {
  const adminId = await requireAdmin();
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success)
    return { success: false as const, error: "Data transaksi tidak valid." };
  const phone = sanitizePhoneInput(parsed.data.customerPhone ?? "");
  const phoneCandidates = getPhoneLookupCandidates(
    parsed.data.customerPhone ?? "",
  );
  try {
    const sale = await db.$transaction(async (tx) => {
      const menuItems = await tx.menuItem.findMany({
        where: {
          id: { in: parsed.data.items.map((item) => item.menuItemId) },
          isAvailable: true,
        },
      });
      if (menuItems.length !== parsed.data.items.length)
        throw new Error("Menu tidak tersedia atau sudah berubah.");
      const menuById = new Map(menuItems.map((item) => [item.id, item]));
      const items = parsed.data.items.map((item) => {
        const menu = menuById.get(item.menuItemId);
        if (!menu) throw new Error("Menu tidak ditemukan.");
        return {
          menuItemId: menu.id,
          itemName: menu.name,
          quantity: item.quantity,
          unitPrice: menu.price,
          subtotal: menu.price * item.quantity,
        };
      });
      const member =
        phoneCandidates.length > 0
          ? await tx.user.findFirst({
              where: {
                phone: { in: phoneCandidates },
                role: Role.MEMBER,
                isActive: true,
              },
              select: { id: true, name: true },
            })
          : null;
      const total = items.reduce((sum, item) => sum + item.subtotal, 0);
      const receiptNumber = `POS-${getJakartaDateCompact()}-${randomBytes(3).toString("hex").toUpperCase()}`;
      const created = await tx.sale.create({
        data: {
          receiptNumber,
          memberId: member?.id ?? null,
          customerName:
            parsed.data.customerName?.trim() || member?.name || null,
          customerPhone: phone || null,
          total,
          paymentMethod: parsed.data.paymentMethod,
          createdById: adminId,
          items: { create: items },
        },
        select: { id: true, receiptNumber: true },
      });

      let pointsEarned = 0;
      if (member) {
        const multiplier = await getPointsMultiplierIdr(tx);
        pointsEarned = Math.floor(total / multiplier);
        if (pointsEarned > 0) {
          await tx.pointLedger.create({
            data: {
              userId: member.id,
              saleId: created.id,
              delta: pointsEarned,
              reason: PointReason.SALE_COMPLETED,
              note: `Poin reward transaksi kasir ${created.receiptNumber}`,
            },
          });
        }
      }

      return {
        receiptNumber: created.receiptNumber,
        pointsEarned,
        memberName: member?.name ?? null,
      };
    });
    revalidatePath("/admin/kasir");
    revalidatePath("/admin/transaksi");
    revalidatePath("/admin/member");
    revalidatePath("/profil");
    return {
      success: true as const,
      receiptNumber: sale.receiptNumber,
      pointsEarned: sale.pointsEarned,
      memberName: sale.memberName,
    };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Transaksi gagal disimpan.",
    };
  }
}

export async function setReviewPublishedAction(input: {
  reviewId: string;
  published: boolean;
}) {
  await requireAdmin();
  const parsed = z
    .object({ reviewId: z.string().min(1), published: z.boolean() })
    .safeParse(input);
  if (!parsed.success)
    return { success: false as const, error: "Data ulasan tidak valid." };
  try {
    await db.review.update({
      where: { id: parsed.data.reviewId },
      data: { isPublished: parsed.data.published },
    });
    revalidatePath("/admin/ulasan");
    revalidatePath("/ulasan");
    revalidatePath("/");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal memperbarui status ulasan.",
    };
  }
}

export async function deleteReviewAction(reviewId: string) {
  await requireAdmin();
  if (!reviewId || reviewId.trim().length === 0) {
    return { success: false as const, error: "ID ulasan tidak valid." };
  }
  try {
    await db.review.delete({
      where: { id: reviewId },
    });
    revalidatePath("/admin/ulasan");
    revalidatePath("/ulasan");
    revalidatePath("/menu");
    revalidatePath("/");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal menghapus ulasan.",
    };
  }
}

export async function verifyMonitoringReportAction(reportId: string) {
  const adminId = await requireAdmin();
  const parsed = z.string().min(1).safeParse(reportId);
  if (!parsed.success)
    return { success: false as const, error: "Laporan tidak valid." };
  try {
    await db.monitoringReport.update({
      where: { id: parsed.data },
      data: { verifiedById: adminId, verifiedAt: new Date() },
    });
    revalidatePath("/admin/monitoring");
    revalidatePath("/admin");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal memverifikasi laporan.",
    };
  }
}

export async function updateValidationConfigAction(input: {
  key: string;
  label: string;
}) {
  await requireAdmin();
  const parsed = z
    .object({ key: z.string().min(1), label: z.string().min(1) })
    .safeParse(input);
  if (!parsed.success)
    return { success: false as const, error: "Data konfigurasi tidak valid." };

  try {
    await db.validationConfig.upsert({
      where: { key: parsed.data.key },
      create: { key: parsed.data.key, label: parsed.data.label },
      update: { label: parsed.data.label },
    });
    revalidatePath("/admin/pengaturan");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Update konfigurasi gagal.",
    };
  }
}

export async function reviewVoucherRecommendationAction(input: {
  recommendationId: string;
  decision: "APPROVED" | "REJECTED";
  voucherTitle: string;
  recommendation: string;
  discountPercent: number;
  discountAmount: number;
  validityDays: number;
  benefitType: "discount" | "free-extra-hour" | "non-discount";
  reason: string;
}) {
  const adminId = await requireAdmin();
  try {
    const result = await reviewVoucherRecommendation(input, adminId, {
      find: (id) =>
        db.voucherRecommendation.findUnique({
          where: { id },
          select: {
            id: true,
            userId: true,
            tierId: true,
            status: true,
            predictedBehavior: true,
          },
        }),
      update: async (id, data) => {
        await db.$transaction(async (tx) => {
          const claimed = await tx.voucherRecommendation.updateMany({
            where: { id, status: "PENDING" },
            data: {
              status: data.status,
              reviewedById: data.reviewedById,
              reviewedAt: data.reviewedAt,
              adminNotes: data.adminNotes,
              predictedBehavior: data.predictedBehavior,
            },
          });
          if (claimed.count === 0) {
            throw new Error("Rekomendasi tidak ditemukan atau sudah ditinjau.");
          }
          if (!data.issuedVoucher) {
            return;
          }
          const existingTier = data.issuedVoucher.existingTierId
            ? await tx.voucherTier.findUnique({
                where: { id: data.issuedVoucher.existingTierId },
                select: {
                  id: true,
                  name: true,
                  value: true,
                  pointCost: true,
                  isActive: true,
                },
              })
            : null;
          const canReuseTier =
            existingTier !== null &&
            existingTier.name === data.issuedVoucher.voucherTitle &&
            existingTier.value === data.issuedVoucher.discountAmount &&
            existingTier.pointCost === 0 &&
            existingTier.isActive === false;
          const tierId = canReuseTier
            ? existingTier.id
            : (
                await tx.voucherTier.create({
                  data: {
                    name: data.issuedVoucher.voucherTitle,
                    value: data.issuedVoucher.discountAmount,
                    pointCost: 0,
                    isActive: false,
                  },
                  select: { id: true },
                })
              ).id;
          const redemption = await tx.voucherRedemption.create({
            data: {
              userId: data.issuedVoucher.userId,
              tierId,
              code: data.issuedVoucher.code,
              status: RedemptionStatus.ACTIVE,
              expiresAt: data.issuedVoucher.expiresAt,
            },
            select: { id: true },
          });
          await tx.voucherRecommendation.update({
            where: { id },
            data: {
              tierId,
              redemptionId: redemption.id,
            },
          });
        });
      },
    });
    if (result.success) {
      revalidatePath("/admin/voucher-recommendations");
      revalidatePath("/profil");
    }
    return result;
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal memproses keputusan rekomendasi voucher.",
    };
  }
}

export async function generateMonthlyAnalyticsSummaryAction(month: string) {
  await requireAdmin();
  const parsed = z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Format periode harus YYYY-MM.")
    .safeParse(month);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Periode tidak valid.",
    };
  }

  const aiUrl = process.env.AI_SERVICE_URL?.trim();
  if (!aiUrl) {
    return {
      success: false as const,
      error: "AI_SERVICE_URL belum dikonfigurasi pada environment aplikasi.",
    };
  }

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const aiKey = process.env.AI_INTERNAL_API_KEY?.trim();
    if (aiKey) headers["X-Internal-Api-Key"] = aiKey;

    const response = await fetch(
      `${aiUrl.replace(/\/$/, "")}/monitoring-summary/monthly`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ month: parsed.data }),
        signal: AbortSignal.timeout(45000),
      },
    );

    if (!response.ok) {
      throw new Error(`Layanan AI gagal merespons (HTTP ${response.status}).`);
    }

    const result: unknown = await response.json();
    if (
      typeof result !== "object" ||
      result === null ||
      !("summary" in result) ||
      typeof result.summary !== "string" ||
      !result.summary.trim()
    ) {
      throw new Error("Respons ringkasan dari layanan AI tidak valid.");
    }

    const summaryText = result.summary.trim();
    const source =
      "source" in result && typeof result.source === "string"
        ? result.source
        : "unknown";
    const modelName =
      "model_name" in result && typeof result.model_name === "string"
        ? result.model_name
        : "unknown";

    await db.analyticsSummary.upsert({
      where: { month: parsed.data },
      create: { month: parsed.data, summary: summaryText },
      update: { summary: summaryText },
    });

    revalidatePath("/admin/analytics");
    return {
      success: true as const,
      month: parsed.data,
      source,
      modelName,
    };
  } catch (error) {
    console.error("Monthly analytics summary generation failed", {
      month: parsed.data,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal membuat ringkasan bulanan AI.",
    };
  }
}

export async function resetMonthlyAnalyticsSummaryAction(month: string) {
  await requireAdmin();
  const parsed = z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Format periode harus YYYY-MM.")
    .safeParse(month);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Periode tidak valid.",
    };
  }

  try {
    await db.analyticsSummary.deleteMany({
      where: { month: parsed.data },
    });
    revalidatePath("/admin/analytics");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal mereset ringkasan bulanan.",
    };
  }
}

function normalizeWorkerPhone(raw: string): string {
  return raw.trim().replace(/[^0-9+]/g, "");
}

const createWorkerSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(100),
  phone: z
    .string()
    .transform(normalizeWorkerPhone)
    .pipe(
      z
        .string()
        .min(9, "Nomor HP minimal 9 digit.")
        .max(20, "Nomor HP maksimal 20 digit."),
    ),
  email: z
    .union([
      z.literal(""),
      z.string().trim().email("Format email tidak valid."),
    ])
    .optional(),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .max(100, "Password maksimal 100 karakter."),
});

const updateWorkerSchema = z.object({
  workerId: z.string().trim().min(1, "ID worker tidak valid."),
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(100),
  phone: z
    .string()
    .transform(normalizeWorkerPhone)
    .pipe(
      z
        .string()
        .min(9, "Nomor HP minimal 9 digit.")
        .max(20, "Nomor HP maksimal 20 digit."),
    ),
  email: z
    .union([
      z.literal(""),
      z.string().trim().email("Format email tidak valid."),
    ])
    .optional(),
});

const resetWorkerPasswordSchema = z.object({
  workerId: z.string().trim().min(1, "ID worker tidak valid."),
  newPassword: z
    .string()
    .min(8, "Password baru minimal 8 karakter.")
    .max(100, "Password baru maksimal 100 karakter."),
});

export async function createWorkerAction(input: {
  name: string;
  phone: string;
  email?: string;
  password: string;
}) {
  await requireAdmin();
  const parsed = createWorkerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data worker tidak valid.",
    };
  }

  const name = parsed.data.name;
  const phone = parsed.data.phone;
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;

  try {
    const duplicate = await db.user.findFirst({
      where: {
        OR: [
          { phone },
          ...(email
            ? [{ email: { equals: email, mode: "insensitive" as const } }]
            : []),
        ],
      },
      select: { id: true, phone: true, email: true },
    });
    if (duplicate) {
      if (duplicate.phone === phone) {
        return {
          success: false as const,
          error: "Nomor HP sudah terdaftar pada akun lain.",
        };
      }
      return {
        success: false as const,
        error: "Email sudah terdaftar pada akun lain.",
      };
    }

    const passwordHash = await hash(parsed.data.password, 10);
    const created = await db.user.create({
      data: {
        name,
        phone,
        email,
        passwordHash,
        role: Role.WORKER,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        isActive: true,
        createdAt: true,
      },
    });

    revalidatePath("/admin/worker");
    revalidatePath("/admin/jadwal");
    return {
      success: true as const,
      worker: {
        id: created.id,
        name: created.name,
        phone: created.phone,
        email: created.email,
        isActive: created.isActive,
        createdAt: created.createdAt.toISOString(),
        shiftsCount: 0,
        reportsCount: 0,
      },
    };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal membuat worker.",
    };
  }
}

export async function updateWorkerAction(input: {
  workerId: string;
  name: string;
  phone: string;
  email?: string;
}) {
  await requireAdmin();
  const parsed = updateWorkerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Data worker tidak valid.",
    };
  }

  const { workerId, name, phone } = parsed.data;
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;

  try {
    const existing = await db.user.findFirst({
      where: { id: workerId, role: Role.WORKER },
      select: { id: true },
    });
    if (!existing) {
      return {
        success: false as const,
        error: "Akun worker tidak ditemukan.",
      };
    }

    const duplicate = await db.user.findFirst({
      where: {
        id: { not: workerId },
        OR: [
          { phone },
          ...(email
            ? [{ email: { equals: email, mode: "insensitive" as const } }]
            : []),
        ],
      },
      select: { id: true, phone: true },
    });
    if (duplicate) {
      return {
        success: false as const,
        error:
          duplicate.phone === phone
            ? "Nomor HP sudah digunakan oleh akun lain."
            : "Email sudah digunakan oleh akun lain.",
      };
    }

    const updated = await db.user.update({
      where: { id: workerId },
      data: { name, phone, email },
      select: { id: true, name: true, phone: true, email: true },
    });

    revalidatePath("/admin/worker");
    revalidatePath("/admin/jadwal");
    return { success: true as const, worker: updated };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal memperbarui worker.",
    };
  }
}

export async function resetWorkerPasswordAction(input: {
  workerId: string;
  newPassword: string;
}) {
  await requireAdmin();
  const parsed = resetWorkerPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Password baru tidak valid.",
    };
  }

  try {
    const existing = await db.user.findFirst({
      where: { id: parsed.data.workerId, role: Role.WORKER },
      select: { id: true },
    });
    if (!existing) {
      return {
        success: false as const,
        error: "Akun worker tidak ditemukan.",
      };
    }

    const passwordHash = await hash(parsed.data.newPassword, 10);
    await db.user.update({
      where: { id: parsed.data.workerId },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    });

    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal mereset password worker.",
    };
  }
}

export async function toggleWorkerActiveAction(input: {
  workerId: string;
  isActive: boolean;
}) {
  await requireAdmin();
  const parsed = z
    .object({
      workerId: z.string().trim().min(1),
      isActive: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { success: false as const, error: "Data status tidak valid." };
  }

  try {
    const existing = await db.user.findFirst({
      where: { id: parsed.data.workerId, role: Role.WORKER },
      select: { id: true },
    });
    if (!existing) {
      return {
        success: false as const,
        error: "Akun worker tidak ditemukan.",
      };
    }

    await db.user.update({
      where: { id: parsed.data.workerId },
      data: {
        isActive: parsed.data.isActive,
        ...(parsed.data.isActive ? {} : { sessionVersion: { increment: 1 } }),
      },
    });

    revalidatePath("/admin/worker");
    revalidatePath("/admin/jadwal");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal mengubah status worker.",
    };
  }
}

export async function deleteWorkerAction(workerId: string) {
  await requireAdmin();
  const parsed = z.string().trim().min(1).safeParse(workerId);
  if (!parsed.success) {
    return { success: false as const, error: "ID worker tidak valid." };
  }

  try {
    const existing = await db.user.findFirst({
      where: { id: parsed.data, role: Role.WORKER },
      select: {
        id: true,
        _count: { select: { shifts: true, reports: true } },
      },
    });
    if (!existing) {
      return {
        success: false as const,
        error: "Akun worker tidak ditemukan.",
      };
    }
    if (existing._count.shifts > 0 || existing._count.reports > 0) {
      return {
        success: false as const,
        error:
          "Worker sudah memiliki riwayat shift atau laporan monitoring. Nonaktifkan akun agar data audit tetap terjaga.",
      };
    }

    await db.user.delete({ where: { id: parsed.data } });
    revalidatePath("/admin/worker");
    revalidatePath("/admin/jadwal");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal menghapus worker.",
    };
  }
}

const workerFeatureSettingsSchema = z.object({
  allowManualToken: z.boolean().optional(),
  cameraOnly: z.boolean().optional(),
  geofenceEnabled: z.boolean().optional(),
  cafeLatitude: z.number().min(-90).max(90).nullable().optional(),
  cafeLongitude: z.number().min(-180).max(180).nullable().optional(),
  geofenceRadiusMeters: z.number().int().min(20).max(5000).optional(),
});

export async function updateWorkerFeatureSettingAction(
  input: z.input<typeof workerFeatureSettingsSchema>,
) {
  await requireAdmin();
  const parsed = workerFeatureSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Pengaturan fitur tidak valid.",
    };
  }

  const data = parsed.data;
  const updates: Array<{ key: string; value: string; description: string }> =
    [];

  if (data.allowManualToken !== undefined) {
    updates.push({
      key: "worker_allow_manual_token",
      value: data.allowManualToken ? "true" : "false",
      description:
        "Izinkan worker menginput kode ruangan secara manual tanpa scan QR.",
    });
  }
  if (data.cameraOnly !== undefined) {
    updates.push({
      key: "worker_camera_only",
      value: data.cameraOnly ? "true" : "false",
      description:
        "Wajibkan worker mengambil foto langsung dari kamera (nonaktifkan upload galeri).",
    });
  }
  if (data.cafeLatitude !== undefined) {
    updates.push({
      key: "cafe_latitude",
      value: data.cafeLatitude === null ? "" : String(data.cafeLatitude),
      description: "Koordinat latitude Kaktus Coffee Place untuk geofencing.",
    });
  }
  if (data.cafeLongitude !== undefined) {
    updates.push({
      key: "cafe_longitude",
      value: data.cafeLongitude === null ? "" : String(data.cafeLongitude),
      description: "Koordinat longitude Kaktus Coffee Place untuk geofencing.",
    });
  }
  if (data.geofenceRadiusMeters !== undefined) {
    updates.push({
      key: "cafe_geofence_radius_meters",
      value: String(data.geofenceRadiusMeters),
      description: "Radius maksimal geofencing monitoring worker (meter).",
    });
  }
  if (data.geofenceEnabled !== undefined) {
    if (data.geofenceEnabled) {
      const existingCoords = await db.systemSetting.findMany({
        where: { key: { in: ["cafe_latitude", "cafe_longitude"] } },
        select: { key: true, value: true },
      });
      const map = new Map(existingCoords.map((r) => [r.key, r.value]));
      const lat =
        data.cafeLatitude !== undefined
          ? data.cafeLatitude
          : Number(map.get("cafe_latitude") ?? "");
      const lng =
        data.cafeLongitude !== undefined
          ? data.cafeLongitude
          : Number(map.get("cafe_longitude") ?? "");
      if (
        lat === null ||
        lng === null ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        (map.get("cafe_latitude") === "" && data.cafeLatitude === undefined) ||
        (map.get("cafe_longitude") === "" && data.cafeLongitude === undefined)
      ) {
        return {
          success: false as const,
          error:
            "Simpan koordinat lokasi Kaktus Coffee (Latitude & Longitude) terlebih dahulu sebelum mengaktifkan Geofencing.",
        };
      }
    }
    updates.push({
      key: "worker_geofence_enabled",
      value: data.geofenceEnabled ? "true" : "false",
      description:
        "Wajibkan worker berada dalam radius GPS Kaktus Coffee saat monitoring.",
    });
  }

  if (!updates.length) {
    return { success: true as const };
  }

  try {
    await db.$transaction(
      updates.map((item) =>
        db.systemSetting.upsert({
          where: { key: item.key },
          create: item,
          update: { value: item.value },
        }),
      ),
    );

    revalidatePath("/admin/worker");
    revalidatePath("/admin/pengaturan");
    revalidatePath("/worker/scan");
    revalidatePath("/worker/monitoring");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menyimpan pengaturan fitur worker.",
    };
  }
}

export async function forceFinalizeMonitoringChainAction(
  chainId: string,
  reason: string,
) {
  const adminId = await requireAdmin();
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    return {
      success: false as const,
      error: "Alasan force finalize wajib diisi.",
    };
  }

  try {
    const requested = await db.monitoringReport.findUnique({
      where: { id: chainId },
      select: { id: true, parentReportId: true, chainStatus: true },
    });
    if (!requested) {
      return {
        success: false as const,
        error: "Laporan monitoring tidak ditemukan.",
      };
    }
    if (requested.chainStatus === ChainStatus.FINALIZED_CLEAN) {
      return {
        success: false as const,
        error: "Laporan monitoring ini sudah ditandai selesai.",
      };
    }
    if (requested.chainStatus === ChainStatus.LEGACY_CLOSED) {
      return {
        success: false as const,
        error: "Data lama tidak dapat di-force finalize.",
      };
    }

    const rootId = requested.parentReportId ?? requested.id;
    await db.$transaction(async (tx) => {
      await tx.monitoringReport.updateMany({
        where: { OR: [{ id: rootId }, { parentReportId: rootId }] },
        data: {
          chainStatus: ChainStatus.FINALIZED_CLEAN,
          finalizedAt: new Date(),
          adminOverrideBy: adminId,
          adminOverrideAt: new Date(),
          adminOverrideReason: trimmedReason,
        },
      });
      await tx.monitoringChainEvent.create({
        data: {
          rootReportId: rootId,
          type: MonitoringChainEventType.FORCE_FINALIZED,
          actorId: adminId,
          reason: trimmedReason,
        },
      });
    });

    revalidatePath("/admin/monitoring");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error ? error.message : "Gagal force finalize chain.",
    };
  }
}

export async function reopenMonitoringChainAction(
  chainId: string,
  reason: string,
) {
  const adminId = await requireAdmin();
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    return {
      success: false as const,
      error: "Alasan reopen wajib diisi.",
    };
  }

  try {
    const requested = await db.monitoringReport.findUnique({
      where: { id: chainId },
      select: { id: true, parentReportId: true, chainStatus: true },
    });
    if (!requested) {
      return {
        success: false as const,
        error: "Laporan monitoring tidak ditemukan.",
      };
    }
    if (requested.chainStatus === ChainStatus.IN_PROGRESS) {
      return {
        success: false as const,
        error: "Chain sudah dalam proses. Tidak perlu reopen.",
      };
    }
    if (requested.chainStatus === ChainStatus.LEGACY_CLOSED) {
      return {
        success: false as const,
        error: "Data lama tidak dapat di-reopen.",
      };
    }

    const rootId = requested.parentReportId ?? requested.id;
    const root = await db.monitoringReport.findUnique({
      where: { id: rootId },
      select: {
        attemptNumber: true,
        extraAttempts: true,
      },
    });
    if (!root) {
      return {
        success: false as const,
        error: "Root report tidak ditemukan.",
      };
    }

    const { MAX_ATTEMPTS } =
      await import("@/features/worker/monitoring-config");
    const { getEffectiveMaxAttempts } =
      await import("@/features/worker/monitoring-config");
    const effectiveMax = getEffectiveMaxAttempts(
      MAX_ATTEMPTS,
      root.extraAttempts,
    );
    const needsExtraAttempt = root.attemptNumber >= effectiveMax;

    await db.$transaction(async (tx) => {
      await tx.monitoringReport.updateMany({
        where: { OR: [{ id: rootId }, { parentReportId: rootId }] },
        data: {
          chainStatus: ChainStatus.IN_PROGRESS,
          finalizedAt: null,
          escalationReason: null,
          adminOverrideBy: null,
          adminOverrideAt: null,
          adminOverrideReason: null,
        },
      });
      if (needsExtraAttempt) {
        await tx.monitoringReport.update({
          where: { id: rootId },
          data: { extraAttempts: { increment: 1 } },
        });
      }
      await tx.monitoringChainEvent.create({
        data: {
          rootReportId: rootId,
          type: MonitoringChainEventType.REOPENED,
          actorId: adminId,
          reason: trimmedReason,
        },
      });
    });

    revalidatePath("/admin/monitoring");
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Gagal reopen chain.",
    };
  }
}
