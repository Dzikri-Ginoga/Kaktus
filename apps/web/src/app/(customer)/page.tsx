import React from "react";
import Link from "next/link";
import { Wifi, PlugZap, MapPin, Star } from "lucide-react";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatRupiah } from "@/lib/money";
import { getHomeData } from "@/features/history/queries/customer-queries";

export const dynamic = "force-dynamic";

function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default async function CustomerHomePage() {
  const [session, { rooms, roomConfigurations, menuItems, reviews }] =
    await Promise.all([auth(), getHomeData()]);

  const minRoomRate =
    rooms.length > 0 ? Math.min(...rooms.map((r) => r.hourlyRate)) : 50000;
  const heroRoomImage =
    "/images/meeting-rooms/gkr/Screenshot 2026-12-03 204500.png";
  const categoriesWithImages = roomConfigurations.filter(
    (c) => c.images.length > 0 || Boolean(c.imageUrl),
  );

  return (
    <div className="min-h-screen bg-kaktus-bg">
      <AppHeader
        rightLabel={session?.user?.name ?? "Login / Register"}
        rightHref={session?.user ? "/profil" : "/login"}
      />

      <div className="px-6 pt-3 pb-8 space-y-6">
        {/* Hero Section */}
        <section className="space-y-3">
          <h1 className="font-serif text-[28px] font-semibold leading-[1.25] text-kaktus-text">
            Ruang untuk ide
            <br />
            yang tumbuh.
          </h1>
          <p className="text-[10px] font-semibold tracking-[1px] text-kaktus-green uppercase">
            KOPI SPESIALTI · RUANG KOLABORASI
          </p>

          {/* Botanical Visual Banner */}
          <div className="relative h-[196px] w-full rounded-[16px] overflow-hidden border border-kaktus-border bg-gradient-to-br from-[#16291d] via-[#131d16] to-[#0d0d0d] flex flex-col justify-end p-5">
            {heroRoomImage ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={encodeURI(heroRoomImage)}
                  alt="Ruang Meeting Kaktus Coffee"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/15" />
              </>
            ) : (
              <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-kaktus-green/10 blur-2xl" />
            )}
            <div className="relative space-y-1">
              <span className="inline-block rounded-full bg-kaktus-green-dark px-2.5 py-0.5 text-[10px] font-semibold text-kaktus-green">
                Suasana Hijau &amp; Tenang
              </span>
              <p className="font-serif text-lg font-semibold text-kaktus-text">
                Saguaro · Parodia · Opuntia · GKR
              </p>
            </div>
          </div>

          <p className="text-sm text-kaktus-muted leading-relaxed">
            Nikmati suasana hijau untuk bekerja, bertemu, dan berbagi cerita.
          </p>

          <div className="space-y-2 pt-1">
            <Link href="/reservasi" className="block">
              <Button className="w-full">Reservasi Ruangan</Button>
            </Link>
            <p className="text-xs text-kaktus-muted text-center">
              Lihat ketersediaan dan reservasi tanpa login.
            </p>
          </div>
        </section>

        {/* Card Temukan Ruangmu */}
        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-base font-semibold text-kaktus-text">
                Temukan ruangmu
              </h2>
              <span className="text-xs font-semibold text-kaktus-green">
                12–50 orang
              </span>
            </div>
            <p className="text-[13px] text-kaktus-muted leading-relaxed">
              Ruangan mulai {formatRupiah(minRoomRate)} / jam. Gabungkan
              Saguaro, Parodia, dan Opuntia untuk kapasitas lebih besar, atau
              pilih Grand Kaktus Room.
            </p>

            {categoriesWithImages.length > 0 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1 -mx-1 px-1">
                {categoriesWithImages.map((cat) => {
                  const cover = cat.imageUrl ?? cat.images[0];
                  const count = cat.images.length;
                  const shortTitle = cat.name.replace(" Configuration", "");
                  return (
                    <Link
                      key={cat.id}
                      href="/reservasi"
                      className="w-[156px] shrink-0 overflow-hidden rounded-[12px] border border-kaktus-border bg-kaktus-surface-alt hover:border-kaktus-green/60 transition-colors"
                    >
                      {cover && (
                        <div className="relative h-24 w-full">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={encodeURI(cover)}
                            alt={shortTitle}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                          {count > 0 && (
                            <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                              {count} foto
                            </span>
                          )}
                        </div>
                      )}
                      <div className="p-2.5 space-y-0.5">
                        <p className="font-serif text-xs font-semibold text-kaktus-text truncate">
                          {shortTitle}
                        </p>
                        <p className="text-[11px] text-kaktus-muted">
                          Kapasitas {cat.totalCapacity} orang
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Menu Pilihan */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-[23px] font-semibold text-kaktus-text">
              Menu pilihan
            </h2>
            <Link
              href="/menu"
              className="text-xs font-medium text-kaktus-green hover:underline"
            >
              Lihat menu
            </Link>
          </div>
          <p className="text-xs text-kaktus-green">
            Hanya untuk dilihat · pemesanan di kasir
          </p>

          <div className="h-[140px] w-full rounded-[16px] border border-kaktus-border bg-gradient-to-tr from-[#1a1814] via-[#1c231c] to-[#121212] p-4 flex flex-col justify-end">
            <p className="text-[11px] text-kaktus-muted">Signature Bar</p>
            <p className="font-serif text-base font-semibold text-kaktus-text">
              Crafted Matcha &amp; Espresso
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            {menuItems.map((item) => (
              <Link
                key={item.id}
                href={`/menu/${item.id}`}
                className="flex items-center justify-between text-xs py-1 hover:opacity-80 transition-opacity"
              >
                <span className="font-serif font-semibold text-kaktus-muted">
                  {item.name}
                </span>
                <span className="font-bold text-kaktus-text">
                  {formatRupiah(item.price)}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Kunjungi Kaktus */}
        <Card>
          <CardContent className="p-4 space-y-2.5">
            <h2 className="font-serif text-base font-semibold text-kaktus-text">
              Kunjungi Kaktus
            </h2>
            <div className="text-[13px] text-kaktus-muted space-y-1">
              <p className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-kaktus-green shrink-0" />
                428 Industrial Blvd
              </p>
              <p>Senin–Jumat 07.00–20.00</p>
              <p>Sabtu–Minggu 08.00–21.00</p>
            </div>
            <div className="flex items-center justify-between pt-1 text-xs border-t border-kaktus-border/60">
              <span className="flex items-center gap-1 text-kaktus-muted">
                <Wifi className="h-3.5 w-3.5 text-kaktus-green" />
                Wi-Fi 350 Mbps
              </span>
              <span className="flex items-center gap-1 font-semibold text-kaktus-text">
                <PlugZap className="h-3.5 w-3.5 text-kaktus-amber" />
                Stopkontak tersedia
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Kata Mereka (Horizontal Reviews) */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-[23px] font-semibold text-kaktus-text">
              Kata mereka
            </h2>
            <Link
              href="/menu"
              className="text-xs text-kaktus-green hover:underline"
            >
              Lihat semua
            </Link>
          </div>

          {reviews.length > 0 ? (
            <div className="flex gap-3 overflow-x-auto pb-2 -mx-6 px-6">
              {reviews.map((rev) => {
                const author = rev.user?.name ?? "Tamu Kaktus";
                return (
                  <div
                    key={rev.id}
                    className="w-[272px] shrink-0 rounded-[16px] border border-kaktus-border bg-kaktus-surface p-4 space-y-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-[12px] bg-kaktus-green-dark flex items-center justify-center text-xs font-semibold text-kaktus-green">
                        {getInitials(author)}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-kaktus-green">
                          {author}
                        </p>
                        <div className="flex items-center gap-0.5 text-kaktus-amber">
                          {Array.from({ length: rev.rating }).map((_, i) => (
                            <Star
                              key={i}
                              className="h-3 w-3 fill-kaktus-amber"
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                    <p className="text-[13px] text-kaktus-text leading-snug line-clamp-3">
                      {rev.comment}
                    </p>
                    {rev.menuName && (
                      <p className="text-[10px] text-kaktus-muted">
                        {rev.menuName}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-kaktus-muted">
              Belum ada ulasan yang ditampilkan.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
