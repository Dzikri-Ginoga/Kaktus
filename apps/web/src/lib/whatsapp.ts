/**
 * WhatsApp integration utilities for manual payment and confirmation flows.
 * Business model: Manual confirmation via WhatsApp without payment gateway.
 */

import { formatRupiah } from "./money";
import { formatBookingSlotRange } from "./time";

export interface BookingWhatsAppPayload {
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  roomNames: string[];
  startsAt: Date | string;
  endsAt: Date | string;
  totalAmount: number;
  invoiceNumber?: string;
}

/**
 * Sanitizes phone number to standard international WhatsApp format without '+' or '0' prefix.
 * e.g., "08123456789" -> "628123456789"
 */
export function sanitizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("62")) {
    return digits;
  }
  return `62${digits}`;
}

/**
 * Generates a pre-filled WhatsApp click-to-chat URL for payment confirmation.
 */
export function createBookingWhatsAppLink(
  payload: BookingWhatsAppPayload,
  adminPhone: string = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ||
    "6287703637788",
): string {
  const sanitizedAdmin = sanitizeWhatsAppPhone(adminPhone);
  const roomsText = payload.roomNames.join(" + ");
  const scheduleText = formatBookingSlotRange(payload.startsAt, payload.endsAt);
  const totalText = formatRupiah(payload.totalAmount);

  const message = [
    `*Halo Admin Kaktus Coffee!* ☕🌿`,
    ``,
    `Saya ingin konfirmasi pembayaran reservasi dengan detail:`,
    `• *Kode Booking:* ${payload.bookingCode}`,
    payload.invoiceNumber ? `• *No. Invoice:* ${payload.invoiceNumber}` : null,
    `• *Nama Tamu:* ${payload.guestName}`,
    `• *No. HP:* ${payload.guestPhone}`,
    `• *Ruangan:* ${roomsText}`,
    `• *Jadwal:* ${scheduleText}`,
    `• *Total Tagihan:* ${totalText}`,
    ``,
    `Bukti transfer pembayaran saya lampirkan berikut ini. Mohon bantuannya untuk verifikasi & konfirmasi slot. Terima kasih!`,
  ]
    .filter(Boolean)
    .join("\n");

  const encodedMessage = encodeURIComponent(message);
  return `https://wa.me/${sanitizedAdmin}?text=${encodedMessage}`;
}
