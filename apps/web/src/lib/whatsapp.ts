/**
 * WhatsApp integration utilities for manual payment and confirmation flows.
 * Business model: Manual confirmation via WhatsApp without payment gateway.
 * Semua teks di-encode UTF-8 dengan encodeURIComponent agar emoji & karakter khusus aman.
 */

import { formatRupiah } from "./money";
import { formatBookingSlotRange } from "./time";

export interface BookingWhatsAppAddon {
  name: string;
  quantity: number;
}

export interface BookingWhatsAppFnbItem {
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface BookingWhatsAppPayload {
  bookingCode: string;
  guestName: string;
  guestPhone: string;
  roomNames: string[];
  startsAt: Date | string;
  endsAt: Date | string;
  totalAmount: number;
  invoiceNumber?: string;
  addons?: BookingWhatsAppAddon[];
  fnbItems?: BookingWhatsAppFnbItem[];
  serviceCharge?: number;
  discount?: number;
  paidTotal?: number;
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

function formatAddonLines(addons?: BookingWhatsAppAddon[]): string {
  if (!addons || addons.length === 0) return "Tidak ada";
  return addons.map((a) => `${a.name} (x${a.quantity})`).join(", ");
}

/**
 * Membuat teks pesan WhatsApp dari customer ke admin.
 */
export function buildCustomerBookingWhatsAppMessage(
  payload: BookingWhatsAppPayload,
): string {
  const roomsText = payload.roomNames.join(" + ");
  const scheduleText = formatBookingSlotRange(payload.startsAt, payload.endsAt);
  const addonsText = formatAddonLines(payload.addons);
  const totalText = formatRupiah(payload.totalAmount);

  return [
    `*Halo Admin Kaktus Coffee!* ☕🌿`,
    ``,
    `Saya ingin konfirmasi pembayaran reservasi dengan detail:`,
    `- *Kode Booking:* ${payload.bookingCode}`,
    payload.invoiceNumber ? `- *No. Invoice:* ${payload.invoiceNumber}` : null,
    `- *Nama:* ${payload.guestName}`,
    `- *No. HP:* ${payload.guestPhone}`,
    `- *Ruangan:* ${roomsText}`,
    `- *Jadwal:* ${scheduleText}`,
    `- *Add-on:* ${addonsText}`,
    `- *Total Tagihan:* ${totalText}`,
    ``,
    `Mohon bantuannya untuk verifikasi & konfirmasi slot. Terima kasih!`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

/**
 * Generates a pre-filled WhatsApp click-to-chat URL for customer -> admin.
 */
export function createBookingWhatsAppLink(
  payload: BookingWhatsAppPayload,
  adminPhone: string = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ||
    "6287703637788",
): string {
  const sanitizedAdmin = sanitizeWhatsAppPhone(adminPhone);
  const message = buildCustomerBookingWhatsAppMessage(payload);
  const encodedMessage = encodeURIComponent(message);
  return `https://wa.me/${sanitizedAdmin}?text=${encodedMessage}`;
}

/**
 * Membuat teks rincian & total terbaru dari admin ke customer via WhatsApp.
 */
export function buildAdminUpdateWhatsAppMessage(
  payload: BookingWhatsAppPayload,
): string {
  const roomsText = payload.roomNames.join(" + ");
  const scheduleText = formatBookingSlotRange(payload.startsAt, payload.endsAt);
  const addonsText = formatAddonLines(payload.addons);
  const totalText = formatRupiah(payload.totalAmount);
  const fnbText =
    payload.fnbItems && payload.fnbItems.length > 0
      ? payload.fnbItems
          .map(
            (item) =>
              `  • ${item.name} x${item.quantity} (${formatRupiah(item.unitPrice * item.quantity)})`,
          )
          .join("\n")
      : null;

  const lines: Array<string | null> = [
    `*Update Rincian Reservasi Kaktus Coffee* ☕🌿`,
    ``,
    `Halo Kak *${payload.guestName}*, berikut rincian terbaru reservasi Anda:`,
    `- *Kode Booking:* ${payload.bookingCode}`,
    payload.invoiceNumber ? `- *No. Invoice:* ${payload.invoiceNumber}` : null,
    `- *Ruangan:* ${roomsText}`,
    `- *Jadwal:* ${scheduleText}`,
    `- *Add-on:* ${addonsText}`,
    fnbText ? `- *Paket / Menu F&B:*\n${fnbText}` : null,
    payload.serviceCharge && payload.serviceCharge > 0
      ? `- *Service F&B:* ${formatRupiah(payload.serviceCharge)}`
      : null,
    payload.discount && payload.discount > 0
      ? `- *Diskon Voucher:* -${formatRupiah(payload.discount)}`
      : null,
    `- *Total Terbaru:* ${totalText}`,
  ];

  if (typeof payload.paidTotal === "number" && payload.paidTotal > 0) {
    lines.push(`- *Sudah Dibayar:* ${formatRupiah(payload.paidTotal)}`);
    const diff = payload.totalAmount - payload.paidTotal;
    if (diff > 0) {
      lines.push(`- *Kurang Bayar:* ${formatRupiah(diff)}`);
    } else if (diff < 0) {
      lines.push(`- *Kelebihan Bayar:* ${formatRupiah(Math.abs(diff))}`);
    }
  }

  lines.push(
    ``,
    `Jika ada pertanyaan atau penyesuaian, silakan balas pesan ini. Terima kasih!`,
  );

  return lines.filter((line): line is string => line !== null).join("\n");
}

/**
 * Generates a pre-filled WhatsApp click-to-chat URL for admin -> customer.
 */
export function createAdminToCustomerWhatsAppLink(
  payload: BookingWhatsAppPayload,
): string {
  const sanitizedCustomer = sanitizeWhatsAppPhone(payload.guestPhone);
  const message = buildAdminUpdateWhatsAppMessage(payload);
  return `https://wa.me/${sanitizedCustomer}?text=${encodeURIComponent(message)}`;
}
