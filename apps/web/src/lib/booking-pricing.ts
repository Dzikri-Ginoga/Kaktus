/**
 * Perhitungan harga & total reservasi Kaktus Coffee Place.
 *
 * ASUMSI BISNIS (mudah diubah di sini):
 * - Service charge F&B:
 *   - NONE         = 0%
 *   - QR_TABLE     = 5% (pesan lewat QR meja)
 *   - FULL_SERVICE = 10% (dilayani penuh)
 * - Service charge dihitung HANYA dari subtotal F&B (tidak termasuk sewa ruangan & add-on).
 * - Total = sewa ruangan + add-on + F&B + service - voucher (minimal 0).
 */

export type FnbServiceModeValue = "NONE" | "QR_TABLE" | "FULL_SERVICE";

export const FNB_SERVICE_RATES: Record<FnbServiceModeValue, number> = {
  NONE: 0,
  QR_TABLE: 5,
  FULL_SERVICE: 10,
};

export const FNB_SERVICE_LABELS: Record<FnbServiceModeValue, string> = {
  NONE: "Tanpa Service F&B (0%)",
  QR_TABLE: "Pesan QR Meja (Service 5%)",
  FULL_SERVICE: "Dilayani Penuh (Service 10%)",
};

export function getServiceChargePercent(mode: FnbServiceModeValue): number {
  return FNB_SERVICE_RATES[mode] ?? 0;
}

export interface FnbLineItemInput {
  unitPrice: number;
  quantity: number;
}

export interface BookingTotalInput {
  roomSubtotal: number;
  addonSubtotal: number;
  fnbItems: FnbLineItemInput[];
  fnbServiceMode: FnbServiceModeValue;
  discount?: number;
}

export interface BookingTotalBreakdown {
  roomSubtotal: number;
  addonSubtotal: number;
  fnbSubtotal: number;
  serviceCharge: number;
  serviceChargePercent: number;
  subtotalBeforeDiscount: number;
  discount: number;
  total: number;
}

export function calculateBookingTotals(
  input: BookingTotalInput,
): BookingTotalBreakdown {
  const roomSubtotal = Math.max(0, Math.round(input.roomSubtotal));
  const addonSubtotal = Math.max(0, Math.round(input.addonSubtotal));

  const fnbSubtotal = input.fnbItems.reduce((sum, item) => {
    const unitPrice = Math.max(0, Math.round(item.unitPrice));
    const quantity = Math.max(0, Math.round(item.quantity));
    return sum + unitPrice * quantity;
  }, 0);

  const serviceChargePercent = getServiceChargePercent(input.fnbServiceMode);
  const serviceCharge =
    fnbSubtotal > 0 && serviceChargePercent > 0
      ? Math.round(fnbSubtotal * (serviceChargePercent / 100))
      : 0;

  const subtotalBeforeDiscount =
    roomSubtotal + addonSubtotal + fnbSubtotal + serviceCharge;

  const rawDiscount = Math.max(0, Math.round(input.discount ?? 0));
  const discount = Math.min(rawDiscount, subtotalBeforeDiscount);
  const total = Math.max(0, subtotalBeforeDiscount - discount);

  return {
    roomSubtotal,
    addonSubtotal,
    fnbSubtotal,
    serviceCharge,
    serviceChargePercent,
    subtotalBeforeDiscount,
    discount,
    total,
  };
}

export function shouldPreserveStoredRoomSubtotal(params: {
  oldRoomIds: string[];
  newRoomIds: string[];
  oldStartsAt: Date;
  newStartsAt: Date;
  oldEndsAt: Date;
  newEndsAt: Date;
}): boolean {
  if (
    params.oldStartsAt.getTime() !== params.newStartsAt.getTime() ||
    params.oldEndsAt.getTime() !== params.newEndsAt.getTime()
  ) {
    return false;
  }
  const oldSorted = [...new Set(params.oldRoomIds)].sort();
  const newSorted = [...new Set(params.newRoomIds)].sort();
  if (oldSorted.length !== newSorted.length) return false;
  return oldSorted.every((id, idx) => id === newSorted[idx]);
}

export function resolveEffectiveBookingTotal(params: {
  autoTotal: number;
  manualTotal?: number | null;
  manualTotalReason?: string | null;
}): {
  total: number;
  manualTotal: number | null;
  manualTotalReason: string | null;
} {
  if (params.manualTotal === null || params.manualTotal === undefined) {
    return {
      total: Math.max(0, Math.round(params.autoTotal)),
      manualTotal: null,
      manualTotalReason: null,
    };
  }

  const rounded = Math.round(params.manualTotal);
  if (!Number.isFinite(rounded) || rounded < 0) {
    throw new Error("Total manual tidak boleh negatif.");
  }
  const reason = params.manualTotalReason?.trim() ?? "";
  if (reason.length < 3) {
    throw new Error("Alasan perubahan total manual minimal 3 karakter.");
  }
  return {
    total: rounded,
    manualTotal: rounded,
    manualTotalReason: reason,
  };
}
