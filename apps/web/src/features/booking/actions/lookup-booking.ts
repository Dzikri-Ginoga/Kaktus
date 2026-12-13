"use server";

import { getBookingByCode } from "@/features/booking/queries/booking-queries";
import { lookupBookingSchema } from "@/features/booking/schemas/booking";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";

export type LookupBookingResult =
  { success: true; code: string } | { success: false; error: string };

export async function lookupBookingAction(
  rawCode: string,
): Promise<LookupBookingResult> {
  const clientIp = await getClientIp();
  const rateLimit = await checkRateLimit(clientIp, {
    action: "booking:lookup",
    windowMs: 10 * 60 * 1000,
    maxAttempts: 30,
  });
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: "Terlalu banyak percobaan. Silakan coba lagi beberapa saat lagi.",
    };
  }

  const parsed = lookupBookingSchema.safeParse({ code: rawCode });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Kode booking tidak valid.",
    };
  }

  const booking = await getBookingByCode(parsed.data.code);
  if (!booking) {
    return {
      success: false,
      error: `Reservasi dengan kode "${parsed.data.code}" tidak ditemukan.`,
    };
  }

  return { success: true, code: booking.code };
}
