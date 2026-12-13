import React from "react";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { Button } from "@/components/ui/button";
import { getBookingByCode } from "@/features/booking/queries/booking-queries";
import { BookingDetailView } from "@/features/booking/components/BookingDetailView";
import {
  getAdminWhatsAppNumber,
  getHoldDurationMinutes,
} from "@/lib/system-settings";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ code: string }>;
}

export default async function BookingDetailPage({ params }: PageProps) {
  const { code } = await params;
  const [booking, session, holdDurationMinutes, adminWhatsAppNumber] =
    await Promise.all([
      getBookingByCode(code),
      auth(),
      getHoldDurationMinutes(),
      getAdminWhatsAppNumber(),
    ]);

  return (
    <div className="min-h-[100dvh]">
      <AppHeader
        rightLabel={session?.user?.name ?? "Masuk"}
        rightHref={session?.user ? "/profil" : "/login"}
      />

      {booking ? (
        <BookingDetailView
          booking={booking}
          holdDurationMinutes={holdDurationMinutes}
          adminWhatsAppNumber={adminWhatsAppNumber}
          isLoggedIn={Boolean(session?.user?.id)}
        />
      ) : (
        <div className="mx-auto w-full max-w-[640px] px-6 py-12 text-center space-y-4">
          <h1 className="font-serif text-2xl font-semibold text-kaktus-text">
            Reservasi Tidak Ditemukan
          </h1>
          <p className="text-xs text-kaktus-muted">
            Kode booking <span className="font-semibold">{code}</span> tidak
            terdaftar di sistem kami.
          </p>
          <div className="pt-2 space-y-2">
            <Link href="/reservasi/cek" className="block">
              <Button variant="secondary" className="w-full">
                Cek Kode Lain
              </Button>
            </Link>
            <Link href="/reservasi" className="block">
              <Button className="w-full">Buat Reservasi Baru</Button>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
