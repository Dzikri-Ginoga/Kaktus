"use server";

import { getBookingByCode } from "@/features/booking/queries/booking-queries";
import { lookupBookingSchema } from "@/features/booking/schemas/booking";

export type LookupBookingResult =
  { success: true; code: string } | { success: false; error: string };

export async function lookupBookingAction(
  rawCode: string,
): Promise<LookupBookingResult> {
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
