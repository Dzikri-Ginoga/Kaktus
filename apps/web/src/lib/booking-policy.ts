/**
 * Kebijakan pembatalan, edit, refund, dan selisih pembayaran reservasi.
 *
 * ASUMSI BISNIS (ditandai di sini supaya mudah diubah):
 * 1. H-1 berarti sampai pukul 23:59:59.999 WIB (Asia/Jakarta, UTC+7) sehari sebelum tanggal pemakaian.
 *    Lewat dari itu: reservasi CONFIRMED tidak dapat diedit atau di-refund, pesanan dianggap jadi.
 * 2. Refund penuh, diproses manual oleh admin; sistem hanya mencatat status & nominal.
 * 3. Jika edit setelah lunas membuat total naik atau turun, sistem mencatat kurang bayar / kelebihan bayar.
 *    Kurang bayar harus dilunasi sebelum status dianggap lunas penuh.
 */

import { BUSINESS_TIMEZONE } from "./time";

export const PAYMENT_METHODS = ["CASH", "DEBIT", "QRIS", "TRANSFER"] as const;
export type SupportedPaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<SupportedPaymentMethod, string> = {
  CASH: "Cash / Tunai",
  DEBIT: "Kartu Debit",
  QRIS: "QRIS",
  TRANSFER: "Transfer Bank",
};

/**
 * Mengambil tanggal YYYY-MM-DD pada zona waktu Asia/Jakarta (WIB).
 */
export function getJakartaDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Menghitung batas waktu H-1: pukul 23:59:59.999 WIB sehari sebelum tanggal pemakaian.
 */
export function getHMinusOneDeadline(startsAt: Date): Date {
  const jakartaDateStr = getJakartaDateKey(startsAt); // YYYY-MM-DD
  const [year, month, day] = jakartaDateStr.split("-").map(Number);

  // Hitung tanggal H-1 dalam UTC calendar date lalu konversi ke akhir hari WIB (+07:00)
  const prevDayUtc = new Date(Date.UTC(year, month - 1, day - 1));
  const prevYear = prevDayUtc.getUTCFullYear();
  const prevMonth = String(prevDayUtc.getUTCMonth() + 1).padStart(2, "0");
  const prevDay = String(prevDayUtc.getUTCDate()).padStart(2, "0");

  return new Date(`${prevYear}-${prevMonth}-${prevDay}T23:59:59.999+07:00`);
}

export interface HMinusOneCheckResult {
  allowed: boolean;
  deadline: Date;
  reason?: string;
}

/**
 * Mengecek apakah reservasi CONFIRMED masih dalam batas H-1 (WIB) untuk diedit atau di-refund.
 */
export function canModifyOrRefundConfirmedBooking(
  startsAt: Date,
  now: Date = new Date(),
): HMinusOneCheckResult {
  const deadline = getHMinusOneDeadline(startsAt);
  if (now.getTime() > deadline.getTime()) {
    return {
      allowed: false,
      deadline,
      reason:
        "Batas H-1 (23:59 WIB sehari sebelum pemakaian) sudah terlewati. Pesanan dianggap jadi dan tidak dapat diedit atau di-refund.",
    };
  }
  return { allowed: true, deadline };
}

export interface PaymentBalanceStatus {
  status: "SETTLED" | "UNDERPAID" | "OVERPAID";
  underpaidAmount: number;
  overpaidAmount: number;
  isFullyPaid: boolean;
}

/**
 * Menghitung selisih antara total tagihan terbaru dengan total yang sudah dibayar.
 */
export function getPaymentBalanceStatus(
  total: number,
  paidTotal: number,
): PaymentBalanceStatus {
  const safeTotal = Math.max(0, Math.round(total));
  const safePaid = Math.max(0, Math.round(paidTotal));
  const diff = safeTotal - safePaid;

  if (diff > 0) {
    return {
      status: "UNDERPAID",
      underpaidAmount: diff,
      overpaidAmount: 0,
      isFullyPaid: false,
    };
  }
  if (diff < 0) {
    return {
      status: "OVERPAID",
      underpaidAmount: 0,
      overpaidAmount: Math.abs(diff),
      isFullyPaid: true,
    };
  }
  return {
    status: "SETTLED",
    underpaidAmount: 0,
    overpaidAmount: 0,
    isFullyPaid: true,
  };
}
