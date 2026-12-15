import React from "react";
import Link from "next/link";
import { Award, Ticket, User } from "lucide-react";
import { PointReason, Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatRupiah } from "@/lib/money";
import { formatJakartaDate } from "@/lib/time";
import { getMemberLoyaltyProfile } from "@/features/loyalty/queries/loyalty-queries";
import { RedeemVoucherButton } from "@/features/loyalty/components/RedeemVoucherButton";
import { LogoutButton } from "@/features/loyalty/components/LogoutButton";
import { CopyCodeButton } from "@/components/shared/CopyCodeButton";

export const dynamic = "force-dynamic";

const ROLE_LABELS: Record<Role, string> = {
  MEMBER: "Member",
  ADMIN: "Admin",
  WORKER: "Staf",
};

const POINT_REASON_LABELS: Record<PointReason, string> = {
  BOOKING_CONFIRMED: "Poin Reservasi",
  BOOKING_COMPLETED: "Poin Reservasi Selesai",
  SALE_COMPLETED: "Poin Kasir",
  VOUCHER_REDEEMED: "Penukaran Voucher",
  MIGRATION_INITIAL_POINTS: "Poin Awal Member",
  ADJUSTMENT: "Penyesuaian Poin",
};

export default async function ProfilPage() {
  const session = await auth();

  if (!session?.user?.id) {
    return (
      <div className="min-h-[100dvh]">
        <AppHeader rightLabel="Beranda" rightHref="/" />
        <div className="mx-auto w-full max-w-[640px] px-6 pt-6 pb-8 space-y-5 md:px-8 md:pt-10 md:pb-12">
          <div className="space-y-1.5">
            <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
              Profil member
            </h1>
            <p className="text-xs text-kaktus-muted leading-relaxed">
              Masuk untuk mengumpulkan poin setiap reservasi dan menukar voucher
              potongan ruangan.
            </p>
          </div>

          <Card>
            <CardContent className="p-5 space-y-3 text-center">
              <User className="h-8 w-8 text-kaktus-muted mx-auto" />
              <h2 className="font-serif text-base font-semibold text-kaktus-text">
                Anda belum masuk
              </h2>
              <p className="text-xs text-kaktus-muted">
                Masuk atau daftar member Kaktus Coffee untuk melihat saldo poin
                dan voucher aktif.
              </p>
              <div className="space-y-2 pt-2">
                <Link href="/login" className="block">
                  <Button className="w-full">Masuk Akun</Button>
                </Link>
                <Link href="/register" className="block">
                  <Button variant="secondary" className="w-full">
                    Daftar Member Baru
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const profile = await getMemberLoyaltyProfile(session.user.id);
  if (!profile) {
    return (
      <div className="min-h-[100dvh]">
        <AppHeader rightLabel="Beranda" rightHref="/" />
        <div className="mx-auto w-full max-w-[640px] px-6 pt-6 pb-8 space-y-5 md:px-8 md:pt-10 md:pb-12">
          <Card>
            <CardContent className="p-5 space-y-3 text-center">
              <User className="h-8 w-8 text-kaktus-muted mx-auto" />
              <h1 className="font-serif text-lg font-semibold text-kaktus-text">
                Profil tidak dapat dimuat
              </h1>
              <p className="text-xs text-kaktus-muted">
                Sesi akun Anda mungkin telah berubah atau dinonaktifkan. Silakan
                masuk kembali.
              </p>
              <div className="space-y-2 pt-2">
                <Link href="/login" className="block">
                  <Button className="w-full">Masuk Kembali</Button>
                </Link>
                <Link href="/" className="block">
                  <Button variant="secondary" className="w-full">
                    Kembali ke Beranda
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const { user, pointsBalance, ledger, tiers, activeRedemptions } = profile;

  return (
    <div className="min-h-[100dvh]">
      <AppHeader rightLabel={user.name} rightHref="/profil" />

      <div className="mx-auto w-full max-w-[1200px] px-6 pt-4 pb-8 space-y-6 md:px-8 md:pt-6 md:pb-10 xl:gap-8">
        <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
          Profil member
        </h1>

        {/* Member Card */}
        <Card className="bg-kaktus-surface border-kaktus-border">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div className="space-y-0.5">
                <p className="font-serif text-xl font-semibold text-kaktus-text">
                  {user.name}
                </p>
                <p className="text-xs text-kaktus-muted">{user.phone}</p>
                {user.email && (
                  <p className="text-xs text-kaktus-muted">{user.email}</p>
                )}
              </div>
              <Badge variant="success">
                <Award className="h-3 w-3" />
                {ROLE_LABELS[user.role] ?? user.role}
              </Badge>
            </div>

            <div className="pt-3 border-t border-kaktus-border/60 flex items-baseline justify-between">
              <span className="text-xs text-kaktus-muted">Saldo Poin</span>
              <span className="font-sans text-3xl font-semibold tabular-nums text-kaktus-green">
                {pointsBalance}{" "}
                <span className="text-xs font-sans font-normal text-kaktus-muted">
                  poin
                </span>
              </span>
            </div>

            {(user.role === Role.ADMIN || user.role === Role.WORKER) && (
              <div className="pt-3 border-t border-kaktus-border/60">
                <Link
                  href={user.role === Role.ADMIN ? "/admin" : "/worker"}
                  className="block"
                >
                  <Button variant="secondary" className="w-full">
                    {user.role === Role.ADMIN
                      ? "Kembali ke Portal Admin"
                      : "Kembali ke Portal Worker"}
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Voucher Aktif */}
        {activeRedemptions.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-kaktus-text">
              Voucher aktif Anda
            </h2>
            <div className="space-y-2">
              {activeRedemptions.map((v) => (
                <Card key={v.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Ticket className="mt-0.5 h-4 w-4 text-kaktus-muted shrink-0" />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-kaktus-text">
                          {v.tier.name}
                        </p>
                        <p className="text-xs font-mono text-kaktus-green">
                          {v.code}
                        </p>
                        <p className="text-xs text-kaktus-muted">
                          {v.tier.value > 0
                            ? `Potongan ${formatRupiah(v.tier.value)}`
                            : "Promo khusus · tunjukkan kode ini ke kasir atau admin"}
                        </p>
                        {v.expiresAt && (
                          <p className="text-xs text-kaktus-muted">
                            Berlaku hingga {formatJakartaDate(v.expiresAt)}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <CopyCodeButton code={v.code} />
                      <Badge variant="success">Aktif</Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Tukar Poin */}
        <section className="space-y-3">
          <h2 className="font-serif text-[22px] font-semibold text-kaktus-text">
            Tukar poin
          </h2>
          <div className="space-y-3">
            {tiers.map((tier) => (
              <Card key={tier.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <h3 className="font-sans text-base font-semibold tabular-nums text-kaktus-text">
                        {tier.name}
                      </h3>
                      <p className="text-xs text-kaktus-muted">
                        Potongan biaya ruangan {formatRupiah(tier.value)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-kaktus-muted">
                      {tier.pointCost} poin
                    </span>
                  </div>

                  <RedeemVoucherButton
                    tierId={tier.id}
                    tierName={tier.name}
                    pointCost={tier.pointCost}
                    disabled={pointsBalance < tier.pointCost}
                  />
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Riwayat Poin */}
        <section className="space-y-3">
          <h2 className="font-serif text-[22px] font-semibold text-kaktus-text">
            Riwayat poin
          </h2>
          {ledger.length === 0 ? (
            <p className="text-xs text-kaktus-muted">
              Belum ada aktivitas poin.
            </p>
          ) : (
            <div className="space-y-2.5">
              {ledger.map((entry) => {
                const isPositive = entry.delta > 0;
                return (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-2 text-xs py-1.5 border-b border-kaktus-border/50 last:border-0"
                  >
                    <div className="space-y-0.5">
                      <p className="text-kaktus-text">
                        {formatJakartaDate(entry.createdAt)} ·{" "}
                        {entry.note ??
                          POINT_REASON_LABELS[entry.reason] ??
                          entry.reason}
                      </p>
                    </div>
                    <span
                      className={
                        isPositive
                          ? "font-semibold text-kaktus-green shrink-0"
                          : "font-semibold text-kaktus-danger shrink-0"
                      }
                    >
                      {isPositive
                        ? `${entry.delta} poin masuk`
                        : `${Math.abs(entry.delta)} poin keluar`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <LogoutButton />
      </div>
    </div>
  );
}
