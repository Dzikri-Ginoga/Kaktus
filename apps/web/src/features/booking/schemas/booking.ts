import { z } from "zod";
import {
  RESERVATION_CLOSE_HOUR,
  RESERVATION_OPEN_HOUR,
} from "@/lib/booking-hours";

export const createBookingSchema = z
  .object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid (YYYY-MM-DD)"),
    startHour: z
      .number()
      .int()
      .min(
        RESERVATION_OPEN_HOUR,
        "Jam mulai reservasi tersedia mulai pukul 08.00 WIB",
      )
      .max(
        RESERVATION_CLOSE_HOUR - 1,
        "Jam mulai reservasi terakhir pukul 20.00 WIB",
      ),
    durationHours: z.number().int().min(1).max(8),
    roomIds: z.array(z.string().min(1)).min(1, "Pilih minimal 1 ruangan"),
    packageId: z.string().min(1).optional(),
    guestCount: z.number().int().min(1).max(500).optional(),
    addons: z
      .array(
        z.object({
          addonId: z.string().min(1),
          quantity: z.number().int().min(1).max(100).default(1),
        }),
      )
      .default([]),
    guestName: z
      .string()
      .trim()
      .min(2, "Nama lengkap minimal 2 karakter")
      .max(100, "Nama terlalu panjang"),
    guestPhone: z
      .string()
      .trim()
      .min(9, "Nomor WhatsApp minimal 9 digit")
      .max(20, "Nomor WhatsApp terlalu panjang"),
    guestEmail: z
      .string()
      .trim()
      .email("Format email tidak valid")
      .optional()
      .or(z.literal("")),
    notes: z.string().trim().max(500).optional(),
    voucherCode: z
      .string()
      .trim()
      .toUpperCase()
      .max(40, "Kode voucher terlalu panjang")
      .optional()
      .or(z.literal("")),
  })
  .refine((d) => d.startHour + d.durationHours <= RESERVATION_CLOSE_HOUR, {
    message: "Reservasi ruangan maksimal selesai pukul 21.00 WIB.",
    path: ["durationHours"],
  });

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const lookupBookingSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, "Masukkan kode booking yang valid (contoh: BK-8842)"),
});

export type LookupBookingInput = z.infer<typeof lookupBookingSchema>;
