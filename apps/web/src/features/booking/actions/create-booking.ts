"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { generateBookingCode, generateInvoiceNumber } from "@/lib/booking-code";
import { calculateHoldExpiresAt } from "@/lib/time";
import { getHoldDurationMinutes } from "@/lib/system-settings";
import { isOverlapError } from "@/lib/prisma-errors";
import { validateRoomCombination } from "@/lib/room-rules";
import { validateReservationHours } from "@/lib/booking-hours";
import { calculateBookingTotals } from "@/lib/booking-pricing";
import { releaseExpiredHoldsForSlot } from "@/features/booking/services/hold-expiry";
import {
  BookingStatus,
  FnbServiceMode,
  PaymentStatus,
  RedemptionStatus,
} from "@prisma/client";
import {
  createBookingSchema,
  type CreateBookingInput,
} from "@/features/booking/schemas/booking";

export type CreateBookingResult =
  { success: true; code: string } | { success: false; error: string };

export type PreviewBookingVoucherResult =
  | {
      success: true;
      voucher: {
        code: string;
        tierName: string;
        value: number;
      };
    }
  | { success: false; error: string };

export async function previewBookingVoucherAction(
  rawCode: string,
): Promise<PreviewBookingVoucherResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { success: false, error: "Masukkan kode voucher terlebih dahulu." };
  }

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return {
      success: false,
      error: "Silakan login sebagai member untuk menggunakan voucher.",
    };
  }

  const redemption = await db.voucherRedemption.findUnique({
    where: { code },
    include: {
      tier: { select: { name: true, value: true } },
      booking: { select: { id: true } },
    },
  });

  if (!redemption || redemption.userId !== userId) {
    return {
      success: false,
      error: "Kode voucher tidak ditemukan pada akun Anda.",
    };
  }
  if (redemption.status !== RedemptionStatus.ACTIVE || redemption.booking) {
    return {
      success: false,
      error: "Voucher ini sudah digunakan atau tidak aktif.",
    };
  }
  if (redemption.expiresAt && redemption.expiresAt.getTime() <= Date.now()) {
    return {
      success: false,
      error: "Masa berlaku voucher ini sudah berakhir.",
    };
  }
  if (redemption.tier.value <= 0) {
    return {
      success: false,
      error:
        "Voucher ini berupa promo khusus non-diskon. Tunjukkan kode voucher langsung ke kasir atau admin via WhatsApp untuk klaim manfaatnya.",
    };
  }

  return {
    success: true,
    voucher: {
      code: redemption.code,
      tierName: redemption.tier.name,
      value: redemption.tier.value,
    },
  };
}

export async function createBookingCore(
  input: CreateBookingInput,
  userId: string | null,
  client: typeof db = db,
): Promise<CreateBookingResult> {
  const parsed = createBookingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data reservasi tidak valid.",
    };
  }

  const data = parsed.data;
  const hoursCheck = validateReservationHours(
    data.startHour,
    data.durationHours,
  );
  if (!hoursCheck.valid) {
    return { success: false, error: hoursCheck.error };
  }

  const startHourPadded = String(data.startHour).padStart(2, "0");
  const startsAt = new Date(`${data.date}T${startHourPadded}:00:00+07:00`);
  const endsAt = new Date(
    startsAt.getTime() + data.durationHours * 60 * 60 * 1000,
  );

  if (startsAt.getTime() <= Date.now()) {
    return {
      success: false,
      error: "Waktu mulai harus lebih besar dari waktu saat ini.",
    };
  }

  try {
    const result = await client.$transaction(async (tx) => {
      const now = new Date();

      // 1. Validasi & ambil package jika ada (termasuk konfigurasi ruangan dinamis)
      let pkg = null;
      if (data.packageId) {
        pkg = await tx.package.findUnique({
          where: { id: data.packageId },
          include: {
            config: {
              include: { items: { include: { room: true } } },
            },
          },
        });
        if (!pkg || !pkg.isActive) {
          throw new Error("Paket meeting tidak ditemukan atau tidak aktif.");
        }
      }

      // 2. Tentukan ruangan fisik yang dipesan.
      // Jika package punya konfigurasi ruangan, gunakan seluruh ruangan pada konfigurasi
      // (mencegah booking sebagian dari kombinasi). Jika tidak, pakai roomIds dari input.
      const roomIds = Array.from(
        new Set(
          pkg?.config
            ? pkg.config.items.map((item) => item.roomId)
            : data.roomIds,
        ),
      );

      // Kunci baris Room secara berurutan untuk menserialisasi request bersamaan pada slot/ruangan yang sama
      const sortedRoomIds = [...roomIds].sort();
      if (sortedRoomIds.length > 0) {
        await tx.$queryRaw`
          SELECT id FROM "Room"
          WHERE id = ANY(${sortedRoomIds}::text[])
          ORDER BY id
          FOR UPDATE
        `;
      }

      const rooms = await tx.room.findMany({
        where: {
          id: { in: roomIds },
          isActive: true,
          isBookable: true,
        },
      });

      if (rooms.length !== roomIds.length) {
        throw new Error(
          "Sebagian ruangan tidak ditemukan, tidak aktif, atau sedang maintenance.",
        );
      }

      const combinationCheck = validateRoomCombination(
        rooms.map((r) => r.slug),
      );
      if (!combinationCheck.valid) {
        throw new Error(
          combinationCheck.error ?? "Kombinasi ruangan tidak valid.",
        );
      }

      // Validasi kapasitas berdasarkan konfigurasi ruangan
      if (data.guestCount) {
        const totalCapacity = rooms.reduce(
          (sum, r) => sum + (r.maxGuestCount || r.capacity),
          0,
        );
        if (data.guestCount > totalCapacity) {
          throw new Error(`Kapasitas maksimal ${totalCapacity} orang.`);
        }
      }

      // 3. Lepas HOLD kedaluwarsa pada slot yang sama sebelum cek bentrok.
      await releaseExpiredHoldsForSlot(tx, roomIds, startsAt, endsAt);

      // 4. Cek bentrok jadwal di BookingRoom
      const conflicts = await tx.bookingRoom.findMany({
        where: {
          roomId: { in: roomIds },
          isActive: true,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
          booking: {
            OR: [
              { status: BookingStatus.CONFIRMED },
              {
                status: BookingStatus.HOLD,
                holdExpiresAt: { gt: now },
              },
            ],
          },
        },
        include: { room: true },
      });

      if (conflicts.length > 0) {
        const conflictNames = conflicts.map((c) => c.room.name).join(", ");
        throw new Error(
          `Ruangan (${conflictNames}) sudah terisi pada jam tersebut. Silakan pilih waktu atau ruangan lain.`,
        );
      }

      // 5. Validasi dan konsumsi voucher jika ada (atomik)
      let discount = 0;
      let redemptionId: string | null = null;
      if (data.redemptionId) {
        if (!userId) {
          throw new Error("Login diperlukan untuk menggunakan voucher.");
        }

        const updateResult = await tx.$executeRaw`
          UPDATE "VoucherRedemption"
          SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
          WHERE id = ${data.redemptionId}
            AND "userId" = ${userId}
            AND status = 'ACTIVE'::"RedemptionStatus"
            AND "usedAt" IS NULL
            AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
        `;

        if (updateResult === 0) {
          const redemption = await tx.voucherRedemption.findUnique({
            where: { id: data.redemptionId },
            include: { tier: true },
          });

          if (!redemption) {
            throw new Error("Voucher tidak ditemukan.");
          }
          if (redemption.userId !== userId) {
            throw new Error("Voucher ini bukan milik Anda.");
          }
          if (redemption.usedAt) {
            throw new Error("Voucher sudah digunakan.");
          }
          if (redemption.expiresAt && redemption.expiresAt <= now) {
            throw new Error("Voucher sudah kedaluwarsa.");
          }
          if (!redemption.tier.isActive) {
            throw new Error("Tier voucher tidak aktif.");
          }
          throw new Error("Voucher tidak dapat digunakan.");
        }

        const redemption = await tx.voucherRedemption.findUnique({
          where: { id: data.redemptionId },
          include: { tier: true },
        });

        if (!redemption?.tier.isActive) {
          throw new Error("Tier voucher tidak aktif.");
        }

        discount = redemption.tier.value;
        redemptionId = redemption.id;
      }

      // 6. Ambil add-on dengan quantity support
      const addonMap = new Map<string, number>();
      data.addons.forEach((addon) => {
        addonMap.set(addon.addonId, addon.quantity);
      });

      const addons =
        data.addons.length > 0
          ? await tx.addon.findMany({
              where: {
                id: { in: Array.from(addonMap.keys()) },
                isActive: true,
              },
            })
          : [];

      // 7. Hitung total biaya di server (Integer Rupiah)
      const hourlyTotal = rooms.reduce((sum, r) => sum + r.hourlyRate, 0);
      const roomSubtotal = hourlyTotal * data.durationHours;
      const addonSubtotal = addons.reduce(
        (sum, a) => sum + a.price * (addonMap.get(a.id) || 1),
        0,
      );

      const baseSubtotal = roomSubtotal + addonSubtotal;
      const discountedSubtotal = Math.max(0, baseSubtotal - discount);

      // 8. Hitung service charge setelah diskon
      let serviceChargeAmount = 0;
      if (pkg && pkg.serviceChargePercent > 0) {
        serviceChargeAmount = Math.round(
          discountedSubtotal * (pkg.serviceChargePercent / 100),
        );
      }

      const total = discountedSubtotal + serviceChargeAmount;

      // 9. Generate kode unik & invoice
      const code = generateBookingCode(5);
      const invoiceNumber = generateInvoiceNumber(now);
      const holdMinutes = await getHoldDurationMinutes(tx);
      const holdExpiresAt = calculateHoldExpiresAt(now, holdMinutes);

      // 10. Simpan Booking + BookingRoom + BookingAddon + Payment + Event
      const booking = await tx.booking.create({
        data: {
          code,
          userId,
          packageId: pkg?.id ?? null,
          redemptionId,
          guestName: data.guestName,
          guestPhone: data.guestPhone,
          guestEmail: data.guestEmail || null,
          guestCount: data.guestCount ?? null,
          date: new Date(`${data.date}T00:00:00Z`),
          startsAt,
          endsAt,
          status: BookingStatus.HOLD,
          holdExpiresAt,
          roomSubtotal,
          addonSubtotal,
          discount,
          total,
          notes: data.notes || null,
          rooms: {
            create: rooms.map((room) => ({
              roomId: room.id,
              hourlyRate: room.hourlyRate,
              startsAt,
              endsAt,
              isActive: true,
            })),
          },
          addons: {
            create: addons.map((addon) => ({
              addonId: addon.id,
              quantity: addonMap.get(addon.id) || 1,
              unitPrice: addon.price,
            })),
          },
          payments: {
            create: {
              invoiceNumber,
              amount: total,
              method: "WHATSAPP_TRANSFER",
              status: PaymentStatus.PENDING,
            },
          },
          events: {
            create: {
              type: "HOLD_CREATED",
              actorId: userId,
              note: `Slot ditahan selama ${holdMinutes} menit untuk konfirmasi pembayaran`,
            },
          },
        },
      });

      return booking.code;
    });

    return { success: true, code: result };
  } catch (err) {
    if (isOverlapError(err)) {
      return {
        success: false,
        error:
          "Slot ruangan baru saja diambil. Silakan pilih waktu atau ruangan lain.",
      };
    }
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat membuat reservasi.";
    return { success: false, error: message };
  }
}

export async function createBookingAction(
  input: CreateBookingInput,
): Promise<CreateBookingResult> {
  const session = await auth();
  const userId = session?.user?.id ?? null;
  const res = await createBookingCore(input, userId, db);
  if (res.success) {
    revalidatePath("/reservasi");
  }
  return res;
}
