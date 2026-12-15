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
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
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

function safeEncodeUri(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    return encodeURI(decodeURI(trimmed));
  } catch {
    return encodeURI(trimmed);
  }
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

  const headerRightHref =
    session?.user?.role === "ADMIN"
      ? "/admin"
      : session?.user?.role === "WORKER"
        ? "/worker"
        : session?.user
          ? "/profil"
          : "/login";
  const headerRightLabel =
    session?.user?.role === "ADMIN"
      ? "Portal Admin"
      : session?.user?.role === "WORKER"
        ? "Portal Worker"
        : (session?.user?.name ?? "Masuk");

  return (
    <div className="relative isolate min-h-[100dvh]">
      <AppHeader rightLabel={headerRightLabel} rightHref={headerRightHref} />

      <div className="mx-auto w-full max-w-[1200px] space-y-8 px-6 pb-8 pt-5 md:space-y-10 md:px-8 md:pb-12 md:pt-8">
        <section className="grid gap-6 lg:grid-cols-2 lg:items-center lg:gap-10">
          <div className="flex flex-col gap-4">
            <h1 className="font-serif text-4xl font-semibold leading-[1.1] tracking-tight text-kaktus-text lg:text-5xl">
              Ruang untuk ide
              <br />
              yang tumbuh
            </h1>
            <p className="max-w-[48ch] text-sm leading-relaxed text-kaktus-muted md:text-base">
              Nikmati suasana hijau untuk bekerja, berdiskusi, dan berbagi
              cerita bersama kopi pilihan di Yogyakarta.
            </p>
            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
              <Link
                href="/reservasi"
                className={cn(
                  buttonVariants({ variant: "primary" }),
                  "h-12 w-full gap-2 px-6 text-sm sm:w-auto",
                )}
              >
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                Reservasi Ruangan
              </Link>
              <Link
                href="/menu"
                className={cn(
                  buttonVariants({ variant: "secondary" }),
                  "h-12 w-full gap-2 px-6 text-sm sm:w-auto",
                )}
              >
                Lihat Menu
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="relative h-[220px] w-full overflow-hidden rounded-[20px] border border-kaktus-border bg-kaktus-surface-alt sm:h-[280px] lg:h-[360px]">
            <Image
              src={heroRoomImage}
              alt="Ruang Meeting Kaktus Coffee"
              fill
              sizes="(max-width: 1023px) 100vw, 560px"
              priority
              className="object-cover"
            />
          </div>
        </section>

        <section>
          <Card className="border-kaktus-border bg-kaktus-surface/70">
            <CardContent className="space-y-4 p-4 md:p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-serif text-xl font-semibold text-kaktus-text md:text-2xl">
                  Temukan ruangmu
                </h2>
                <span className="shrink-0 text-xs font-medium text-kaktus-muted md:text-sm">
                  12–50 orang
                </span>
              </div>
              <p className="max-w-[68ch] text-xs leading-relaxed text-kaktus-muted md:text-sm">
                Ruangan mulai {formatRupiah(minRoomRate)} / jam. Gabungkan
                Saguaro, Parodia, dan Opuntia untuk kapasitas lebih besar, atau
                pilih Grand Kaktus Room.
              </p>

              {categoriesWithImages.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
                  {categoriesWithImages.slice(0, 3).map((cat) => {
                    const cover =
                      safeEncodeUri(cat.imageUrl) ??
                      safeEncodeUri(cat.images[0]);
                    const shortTitle = cat.name.replace(" Configuration", "");
                    return (
                      <Link
                        key={cat.id}
                        href="/reservasi"
                        className="group overflow-hidden rounded-[12px] border border-kaktus-border bg-kaktus-surface-alt transition-colors hover:border-kaktus-green/60 hover:bg-kaktus-surface-hover/80"
                      >
                        <div className="relative h-32 w-full overflow-hidden md:h-40">
                          {cover && (
                            <Image
                              src={cover}
                              alt={shortTitle}
                              fill
                              sizes="(max-width: 639px) 100vw, 33vw"
                              className="object-cover"
                            />
                          )}
                        </div>
                        <div className="space-y-0.5 p-3">
                          <p className="truncate font-sans text-sm font-medium text-kaktus-text">
                            {shortTitle}
                          </p>
                          <p className="text-xs text-kaktus-muted">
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
                className="inline-flex w-full items-center justify-center gap-1 pt-1 text-xs font-semibold text-kaktus-green hover:underline md:text-sm"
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
              <p className="text-xs text-kaktus-muted">
                Pemesanan langsung di kasir
              </p>
              <div className="space-y-2 pt-1">
                {menuItems.map((item) => (
                  <Link
                    key={item.id}
                    href={`/menu/${item.id}`}
                    className="-mx-2 flex min-w-0 items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-xs transition-colors hover:bg-kaktus-surface-hover/80 md:gap-4 md:py-2 md:text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-kaktus-border bg-kaktus-surface-hover md:h-14 md:w-14">
                        <MenuItemArtwork
                          id={item.id}
                          name={item.name}
                          category={item.category}
                          imageUrl={item.imageUrl}
                          sizes="56px"
                        />
                      </span>
                      <span className="truncate font-sans font-medium text-kaktus-muted">
                        {item.name}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-kaktus-text">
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
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-kaktus-muted" />
                    Jl. Gondang Raya No.4-5, RT.08/RW.63, Kentungan,
                    Condongcatur, Kec. Depok, Kabupaten Sleman, Daerah Istimewa
                    Yogyakarta 55283
                  </p>
                  <p className="flex items-start gap-2">
                    <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-kaktus-muted" />
                    <span>
                      Kafe buka setiap hari 08.00–23.00 WIB
                      <br />
                      Reservasi ruangan 08.00–21.00 WIB
                    </span>
                  </p>
                  <a
                    href="https://maps.google.com/?q=Jl.+Gondang+Raya+No.4-5,+Kentungan,+Condongcatur,+Depok,+Sleman,+Yogyakarta+55283"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 font-semibold text-kaktus-green hover:underline"
                  >
                    <MapPinned className="h-4 w-4" /> Buka di Google Maps
                  </a>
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
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-kaktus-surface-hover text-xs font-semibold text-kaktus-text">
                          {getInitials(author)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-kaktus-text md:text-sm">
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
                        <p className="text-xs text-kaktus-muted">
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
      </div>
    </div>
  );
}
