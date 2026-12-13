import React from "react";
import Link from "next/link";
import { Search, Calendar } from "lucide-react";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatRupiah } from "@/lib/money";
import { formatBookingSlotRange } from "@/lib/time";
import { getCustomerBookings } from "@/features/history/queries/customer-queries";

export const dynamic = "force-dynamic";

export default async function RiwayatPage() {
  const session = await auth();

  if (!session?.user?.id) {
    return (
      <div className="min-h-[100dvh]">
        <AppHeader />
        <div className="mx-auto w-full max-w-[640px] px-6 pt-6 pb-8 space-y-5 md:px-8 md:pt-10 md:pb-12">
          <div className="space-y-1.5">
            <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
              Riwayat
            </h1>
            <p className="text-xs text-kaktus-muted leading-relaxed">
              Masuk untuk melihat semua riwayat reservasi ruangan Anda, atau cek
              reservasi tamu menggunakan kode booking.
            </p>
          </div>

          <Card>
            <CardContent className="p-5 space-y-3 text-center">
              <Calendar className="h-8 w-8 text-kaktus-green mx-auto" />
              <h2 className="font-serif text-base font-semibold text-kaktus-text">
                Belum masuk akun
              </h2>
              <p className="text-xs text-kaktus-muted">
                Login agar semua reservasi Anda tersimpan otomatis di riwayat.
              </p>
              <div className="space-y-2 pt-2">
                <Link href="/login" className="block">
                  <Button className="w-full">Masuk Akun</Button>
                </Link>
                <Link href="/reservasi/cek" className="block">
                  <Button variant="secondary" className="w-full">
                    <Search className="h-4 w-4" />
                    Cek dengan Kode Booking
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const bookings = await getCustomerBookings(session.user.id);

  return (
    <div className="min-h-[100dvh]">
      <AppHeader
        rightLabel={session.user.name ?? "Profil"}
        rightHref="/profil"
      />

      <div className="mx-auto w-full max-w-[1200px] px-6 pt-4 pb-8 space-y-5 md:px-8 md:pt-6 md:pb-10 xl:gap-8">
        <div className="flex items-center justify-between">
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
            Riwayat
          </h1>
          <Link
            href="/reservasi/cek"
            className="text-xs font-semibold text-kaktus-green hover:underline"
          >
            Cek kode
          </Link>
        </div>

        {bookings.length === 0 ? (
          <Card className="md:col-span-2">
            <CardContent className="p-6 text-center space-y-3">
              <p className="text-xs text-kaktus-muted">
                Anda belum memiliki riwayat reservasi ruangan.
              </p>
              <Link href="/reservasi" className="block">
                <Button className="w-full">Buat Reservasi Pertama</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {bookings.map((b) => {
              const roomNames = b.rooms.map((r) => r.room.name).join(" + ");
              return (
                <Link
                  key={b.id}
                  href={`/reservasi/${b.code}`}
                  className="block"
                >
                  <Card className="hover:bg-kaktus-surface-hover transition-colors">
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-base font-semibold text-kaktus-text">
                          {b.code}
                        </span>
                        <StatusBadge status={b.status} />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-medium text-kaktus-text">
                          {roomNames}
                        </p>
                        <p className="text-xs text-kaktus-muted">
                          {formatBookingSlotRange(b.startsAt, b.endsAt)}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-kaktus-border/60 text-xs">
                        <span className="text-kaktus-muted">Total</span>
                        <span className="font-semibold tabular-nums text-kaktus-green">
                          {formatRupiah(b.total)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
