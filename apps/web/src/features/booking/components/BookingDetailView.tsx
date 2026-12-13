import React from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { BookingStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BackButton } from "@/components/shared/BackButton";
import { CopyCodeButton } from "@/components/shared/CopyCodeButton";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PriceBreakdown } from "@/components/shared/PriceBreakdown";
import { formatRupiah } from "@/lib/money";
import { HoldCountdown } from "./HoldCountdown";
import {
  formatJakartaDate,
  formatJakartaTime,
  formatBookingSlotRange,
} from "@/lib/time";
import { createBookingWhatsAppLink } from "@/lib/whatsapp";

export interface BookingDetailProps {
  booking: {
    id: string;
    code: string;
    guestName: string;
    guestPhone: string;
    guestEmail: string | null;
    guestCount?: number | null;
    startsAt: Date;
    endsAt: Date;
    status: BookingStatus;
    holdExpiresAt: Date | null;
    roomSubtotal: number;
    addonSubtotal: number;
    fnbSubtotal?: number;
    serviceCharge?: number;
    discount: number;
    total: number;
    manualTotal?: number | null;
    paidTotal?: number;
    rooms: Array<{
      room: { id: string; name: string; capacity: number; hourlyRate: number };
    }>;
    addons: Array<{
      unitPrice: number;
      quantity: number;
      addon: { id: string; name: string };
    }>;
    fnbItems?: Array<{
      itemName: string;
      unitPrice: number;
      quantity: number;
    }>;
    payments: Array<{
      invoiceNumber: string;
      status: string;
    }>;
  };
  holdDurationMinutes?: number;
  adminWhatsAppNumber?: string;
  isLoggedIn?: boolean;
}

export function BookingDetailView({
  booking,
  holdDurationMinutes = 45,
  adminWhatsAppNumber,
  isLoggedIn = false,
}: BookingDetailProps) {
  const roomNames = booking.rooms.map((r) => r.room.name);
  const totalCapacity = booking.rooms.reduce(
    (sum, r) => sum + r.room.capacity,
    0,
  );
  const effectiveTotal = booking.manualTotal ?? booking.total;
  const paidTotal = booking.paidTotal ?? 0;
  const remainingBalance = Math.max(0, effectiveTotal - paidTotal);
  const invoiceNumber = booking.payments[0]?.invoiceNumber;

  const waLink = createBookingWhatsAppLink(
    {
      bookingCode: booking.code,
      guestName: booking.guestName,
      guestPhone: booking.guestPhone,
      roomNames,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      totalAmount: effectiveTotal,
      invoiceNumber,
      addons: booking.addons.map((a) => ({
        name: a.addon.name,
        quantity: a.quantity,
      })),
      fnbItems: booking.fnbItems?.map((item) => ({
        name: item.itemName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
      serviceCharge: booking.serviceCharge,
      discount: booking.discount,
      paidTotal: booking.paidTotal,
    },
    adminWhatsAppNumber,
  );

  const isHold = booking.status === BookingStatus.HOLD;
  const isExpiredOrCancelled =
    booking.status === BookingStatus.EXPIRED ||
    booking.status === BookingStatus.CANCELLED;

  return (
    <div className="mx-auto w-full max-w-5xl px-6 pb-8 pt-4 space-y-5 md:px-8 md:pt-6 md:pb-10 xl:max-w-6xl xl:px-12">
      <BackButton label="Kembali" />

      <div className="space-y-2.5">
        <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
          {isHold ? "Slot Ditahan" : "Detail Reservasi"}
        </h1>
        <div>
          <StatusBadge status={booking.status} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-serif text-[34px] font-semibold leading-tight text-kaktus-text tracking-tight">
            {booking.code}
          </p>
          <CopyCodeButton code={booking.code} label="Salin kode" />
        </div>
      </div>

      {/* Timer Card saat status HOLD */}
      {isHold && booking.holdExpiresAt && (
        <Card>
          <CardContent className="p-4 space-y-2.5">
            <h2 className="font-serif text-base font-semibold text-kaktus-text">
              Selesaikan melalui WhatsApp
            </h2>
            <div className="py-1">
              <HoldCountdown
                holdExpiresAt={booking.holdExpiresAt.toISOString()}
              />
            </div>
            <div className="text-xs text-kaktus-muted space-y-0.5">
              <p>Sisa waktu penahanan slot</p>
              <p>
                Berakhir {formatJakartaDate(booking.holdExpiresAt)}, pukul{" "}
                {formatJakartaTime(booking.holdExpiresAt)}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Info saat EXPIRED / CANCELLED */}
      {isExpiredOrCancelled && (
        <div className="rounded-[14px] border border-kaktus-danger/30 bg-kaktus-danger-dark p-4 text-xs text-kaktus-danger space-y-1">
          <p className="font-semibold">
            {booking.status === BookingStatus.EXPIRED
              ? `Waktu penahanan slot (${holdDurationMinutes} menit) telah habis.`
              : "Reservasi ini telah dibatalkan."}
          </p>
          <p className="opacity-85">
            Slot ruangan telah dilepas kembali dan dapat dipesan ulang.
          </p>
        </div>
      )}

      {/* Ringkasan Ruangan & Biaya */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="space-y-1">
            <h3 className="font-serif text-base font-semibold text-kaktus-text">
              {roomNames.join(" + ")}
            </h3>
            <p className="text-xs text-kaktus-muted">
              {formatBookingSlotRange(booking.startsAt, booking.endsAt)}
            </p>
            <p className="text-xs text-kaktus-muted">
              Atas nama {booking.guestName} ({booking.guestPhone}) ·{" "}
              {booking.guestCount
                ? `${booking.guestCount} tamu`
                : `Kapasitas hingga ${totalCapacity} orang`}
            </p>
          </div>

          {booking.addons.length > 0 && (
            <div className="border-t border-kaktus-border/60 pt-3 space-y-1.5">
              <p className="text-xs font-semibold text-kaktus-text">
                Tambahan fasilitas
              </p>
              <ul className="space-y-1 text-xs text-kaktus-muted">
                {booking.addons.map((item) => (
                  <li
                    key={item.addon.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span>
                      {item.addon.name} × {item.quantity}
                    </span>
                    <span className="text-kaktus-text">
                      {formatRupiah(item.unitPrice * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {booking.fnbItems && booking.fnbItems.length > 0 && (
            <div className="border-t border-kaktus-border/60 pt-3 space-y-1.5">
              <p className="text-xs font-semibold text-kaktus-text">
                Rincian F&amp;B
              </p>
              <ul className="space-y-1 text-xs text-kaktus-muted">
                {booking.fnbItems.map((item, idx) => (
                  <li
                    key={`${item.itemName}-${idx}`}
                    className="flex items-center justify-between gap-2"
                  >
                    <span>
                      {item.itemName} × {item.quantity}
                    </span>
                    <span className="text-kaktus-text">
                      {formatRupiah(item.unitPrice * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="border-t border-kaktus-border pt-3 space-y-3">
            <PriceBreakdown
              roomSubtotal={booking.roomSubtotal}
              addonSubtotal={booking.addonSubtotal}
              fnbSubtotal={booking.fnbSubtotal ?? 0}
              serviceCharge={booking.serviceCharge ?? 0}
              discount={booking.discount}
              total={effectiveTotal}
            />
            {(paidTotal > 0 || !isExpiredOrCancelled) && (
              <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-kaktus-muted">Sudah dibayar</span>
                  <span className="font-semibold text-kaktus-green">
                    {formatRupiah(paidTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-kaktus-muted">Sisa tagihan</span>
                  <span className="font-semibold text-kaktus-text">
                    {remainingBalance === 0
                      ? "Lunas"
                      : formatRupiah(remainingBalance)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* CTA WhatsApp untuk HOLD */}
      {isHold && (
        <div className="space-y-3">
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-[12px] bg-kaktus-green-solid px-5 py-3 text-sm font-semibold text-kaktus-green-ink transition-colors hover:bg-kaktus-green-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MessageCircle className="h-4 w-4" />
            Lanjut ke WhatsApp
          </a>
          <p className="text-xs text-kaktus-green leading-relaxed">
            Admin memandu pembayaran dan perubahan paket lewat WhatsApp.
          </p>
          <p className="text-xs text-kaktus-muted leading-relaxed">
            Slot dilepas otomatis jika batas waktu penahanan habis. Reservasi
            dikonfirmasi setelah pembayaran dicatat admin.
          </p>
        </div>
      )}

      {/* Aksi tambahan */}
      {(isExpiredOrCancelled || isLoggedIn) && (
        <div className="space-y-2.5 pt-1">
          {isExpiredOrCancelled ? (
            <Link href="/reservasi" className="block">
              <Button type="button" className="w-full">
                Buat Reservasi Baru
              </Button>
            </Link>
          ) : (
            <Link href="/riwayat" className="block">
              <Button type="button" variant="secondary" className="w-full">
                Lihat Riwayat Reservasi
              </Button>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
