import React from "react";
import Link from "next/link";
import Image from "next/image";
import {
  MapPin,
  Star,
  CalendarDays,
  ArrowRight,
  MapPinned,
  Clock3,
} from "lucide-react";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { MenuItemArtwork } from "@/components/shared/MenuItemArtwork";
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
    "/images/meeting-rooms/gkr/Screenshot%202026-12-03%20204500.png";
  const categoriesWithImages = roomConfigurations.filter(
    (c) => c.images.length > 0 || Boolean(c.imageUrl),
  );

  return (
    <div className="kaktus-botanical relative isolate min-h-screen bg-kaktus-bg">
      <AppHeader
        rightLabel={session?.user?.name ?? "Login / Register"}
        rightHref={session?.user ? "/profil" : "/login"}
      />

      <main className="mx-auto w-full max-w-[1440px] space-y-6 px-6 pb-8 pt-5 md:max-w-[760px] md:space-y-5 md:px-6 md:pb-8 md:pt-4 xl:max-w-[1200px] xl:px-8">
        <section className="flex flex-col gap-4 md:gap-4 xl:grid xl:grid-cols-2 xl:items-stretch xl:gap-8">
          <div className="flex flex-col gap-3 md:gap-2.5">
            <h1 className="font-serif text-[28px] font-semibold leading-[1.15] text-kaktus-text md:text-[32px] xl:text-[38px]">
              Ruang untuk ide
              <br />
              yang tumbuh.
            </h1>
            <p className="text-[10px] font-semibold uppercase tracking-[1px] text-kaktus-green md:text-xs">
              KOPI · RELAKSASI · RUANG KOLABORASI
            </p>

            <div className="relative h-[196px] w-full overflow-hidden rounded-[16px] border border-kaktus-border bg-gradient-to-br from-[#16291d] via-[#131d16] to-[#0d0d0d] md:mt-0 md:h-[240px] xl:h-[300px]">
              <Image
                src={heroRoomImage}
                alt="Ruang Meeting Kaktus Coffee"
                fill
                sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 680px"
                priority
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/15" />
              <div className="absolute bottom-4 left-4 space-y-1 md:bottom-5 md:left-5">
                <span className="inline-flex items-center gap-1 rounded-full bg-kaktus-green-solid px-2.5 py-1 text-[10px] font-semibold text-kaktus-green-ink md:text-xs">
                  <Star className="h-3 w-3 fill-current" />
                  Rekomendasi Ruangan
                </span>
                <p className="font-serif text-base font-semibold text-white md:text-xl xl:text-2xl">
                  Saguaro · Parodia · Opuntia · GKR
                </p>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-kaktus-muted">
              Nikmati suasana hijau untuk bekerja, berdiskusi, dan berbagi
              cerita.
            </p>
            <Link href="/reservasi" className="block md:mt-1">
              <Button className="h-12 w-full gap-2 text-sm">
                <CalendarDays className="h-4 w-4" />
                Reservasi Ruangan
              </Button>
            </Link>
            <Link
              href="/reservasi"
              className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-kaktus-green hover:underline"
            >
              Lihat semua fasilitas dan keunggulan{" "}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <Card className="h-fit border-kaktus-border bg-kaktus-surface/70 md:mt-1">
            <CardContent className="space-y-3 p-4 md:p-5 xl:p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-serif text-lg font-semibold text-kaktus-text md:text-xl">
                  Temukan ruangmu
                </h2>
                <span className="shrink-0 text-xs font-semibold text-kaktus-green">
                  12–50 orang
                </span>
              </div>
              <p className="text-xs leading-relaxed text-kaktus-muted md:text-sm">
                Ruangan mulai {formatRupiah(minRoomRate)} / jam. Gabungkan
                Saguaro, Parodia, dan Opuntia untuk kapasitas lebih besar, atau
                pilih Grand Kaktus Room.
              </p>

              {categoriesWithImages.length > 0 && (
                <div className="grid grid-cols-3 gap-2 md:gap-2.5">
                  {categoriesWithImages.slice(0, 3).map((cat) => {
                    const cover = cat.imageUrl ?? cat.images[0];
                    const shortTitle = cat.name.replace(" Configuration", "");
                    return (
                      <Link
                        key={cat.id}
                        href="/reservasi"
                        className="overflow-hidden rounded-[12px] border border-kaktus-border bg-kaktus-surface-alt transition-colors hover:border-kaktus-green/60"
                      >
                        <div className="relative h-24 w-full md:h-28 xl:h-32">
                          {cover && (
                            <Image
                              src={encodeURI(cover)}
                              alt={shortTitle}
                              fill
                              sizes="(max-width: 767px) 45vw, (max-width: 1023px) 22vw, 180px"
                              className="object-cover"
                            />
                          )}
                        </div>
                        <div className="space-y-0.5 p-2 md:p-2.5">
                          <p className="truncate font-serif text-xs font-semibold text-kaktus-text md:text-sm">
                            {shortTitle}
                          </p>
                          <p className="text-[10px] text-kaktus-muted md:text-xs">
                            Kapasitas {cat.totalCapacity} orang
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
              <Link
                href="/reservasi"
                className="inline-flex w-full items-center justify-center gap-1 pt-1 text-xs font-semibold text-kaktus-green hover:underline"
              >
                Lihat semua ruangan <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        </section>

        <section className="flex flex-col gap-4 xl:grid xl:grid-cols-2 xl:items-start xl:gap-8">
          <Card className="h-full border-kaktus-border bg-kaktus-surface/70">
            <CardContent className="space-y-3 p-4 md:p-5 xl:p-6">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-serif text-xl font-semibold text-kaktus-text md:text-2xl">
                  Menu pilihan
                </h2>
                <Link
                  href="/menu"
                  className="shrink-0 text-xs font-semibold text-kaktus-green hover:underline"
                >
                  Lihat menu <ArrowRight className="inline h-3.5 w-3.5" />
                </Link>
              </div>
              <p className="text-xs text-kaktus-green">
                Hanya untuk dilihat · pemesanan di kasir
              </p>
              <div className="flex h-[140px] items-end rounded-[16px] border border-kaktus-border bg-gradient-to-tr from-[#1a1814] via-[#1c231c] to-[#121212] p-4 md:h-[160px]">
                <div>
                  <p className="text-[11px] text-kaktus-muted">Signature Bar</p>
                  <p className="font-serif text-lg font-semibold text-kaktus-text">
                    Crafted Matcha &amp; Espresso
                  </p>
                </div>
              </div>
              <div className="space-y-2 pt-1">
                {menuItems.map((item) => (
                  <Link
                    key={item.id}
                    href={`/menu/${item.id}`}
                    className="flex min-w-0 items-center justify-between gap-3 rounded-xl py-1.5 text-xs transition-opacity hover:opacity-80 md:gap-4 md:py-2 md:text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-kaktus-border bg-kaktus-green-dark md:h-14 md:w-14">
                        <MenuItemArtwork
                          id={item.id}
                          name={item.name}
                          category={item.category}
                          imageUrl={item.imageUrl}
                          sizes="56px"
                        />
                      </span>
                      <span className="truncate font-serif font-semibold text-kaktus-muted">
                        {item.name}
                      </span>
                    </span>
                    <span className="shrink-0 font-bold text-kaktus-text">
                      {formatRupiah(item.price)}
                    </span>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="h-full overflow-hidden border-kaktus-border bg-kaktus-surface/70">
            <CardContent className="grid h-full gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(120px,0.8fr)] md:p-5 xl:p-6">
              <div className="space-y-4">
                <h2 className="font-serif text-xl font-semibold text-kaktus-text md:text-2xl">
                  Kunjungi Kaktus
                </h2>
                <div className="space-y-3 text-xs text-kaktus-muted md:text-sm">
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-kaktus-green" />
                    Jl. Sriwedari, Blora
                  </p>
                  <p className="flex items-start gap-2">
                    <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-kaktus-green" />
                    <span>
                      Senin–Jumat 07.00–20.00
                      <br />
                      Sabtu–Minggu 08.00–21.00
                    </span>
                  </p>
                  <Link
                    href="/reservasi"
                    className="inline-flex items-center gap-2 font-semibold text-kaktus-green hover:underline"
                  >
                    <MapPinned className="h-4 w-4" /> Lihat fasilitas
                  </Link>
                </div>
              </div>
              <div className="relative min-h-[140px] overflow-hidden rounded-xl border border-kaktus-border bg-kaktus-surface-alt sm:min-h-full">
                <Image
                  src="/images/logo/foto%20depan.jpg"
                  alt="Tampak depan Kaktus Coffee Place"
                  fill
                  sizes="(max-width: 639px) 100vw, 40vw"
                  className="object-cover"
                />
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="space-y-3 md:space-y-4">
          <div className="flex items-baseline justify-between gap-4 px-1">
            <h2 className="font-serif text-xl font-semibold text-kaktus-text md:text-2xl">
              Kata mereka
            </h2>
            <Link
              href="/ulasan"
              className="shrink-0 text-xs font-semibold text-kaktus-green hover:underline"
            >
              Lihat semua <ArrowRight className="inline h-3.5 w-3.5" />
            </Link>
          </div>
          {reviews.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 md:gap-4">
              {reviews.map((rev) => {
                const author =
                  rev.reviewerName ?? rev.user?.name ?? "Tamu Kaktus";
                return (
                  <Card
                    key={rev.id}
                    className="h-full border-kaktus-border bg-kaktus-surface/70"
                  >
                    <CardContent className="space-y-2.5 p-4 md:p-5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-kaktus-green-dark text-xs font-semibold text-kaktus-green">
                          {getInitials(author)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-kaktus-green md:text-sm">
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
                      <p className="line-clamp-3 text-[13px] leading-snug text-kaktus-text md:text-sm">
                        {rev.comment}
                      </p>
                      {rev.menuName && (
                        <p className="text-[10px] text-kaktus-muted">
                          {rev.menuName}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-kaktus-muted">
              Belum ada ulasan yang ditampilkan.
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
