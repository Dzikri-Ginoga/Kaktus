import React from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { MenuItemArtwork } from "@/components/shared/MenuItemArtwork";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatRupiah } from "@/lib/money";
import { getMenuCatalog } from "@/features/history/queries/customer-queries";

export const dynamic = "force-dynamic";

export default async function MenuPage() {
  const [session, { menuItems, reviews }] = await Promise.all([
    auth(),
    getMenuCatalog(),
  ]);

  const categories = Array.from(new Set(menuItems.map((m) => m.category)));

  return (
    <div className="min-h-screen bg-kaktus-bg">
      <AppHeader
        rightLabel={session?.user?.name ?? "Login / Register"}
        rightHref={session?.user ? "/profil" : "/login"}
      />

      <div className="mx-auto w-full max-w-[1440px] px-6 pt-4 pb-8 space-y-6 md:px-8 md:pt-6 md:pb-10 md:grid md:grid-cols-2 md:items-start md:gap-6 md:space-y-0 xl:px-12 xl:gap-8">
        <div className="space-y-1.5 md:col-span-2">
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
            Menu Kaktus
          </h1>
          <p className="text-xs text-kaktus-green">
            Hanya untuk dilihat · pemesanan langsung di kasir
          </p>
        </div>

        {/* Categories & Menu Items */}
        {categories.map((category) => {
          const items = menuItems.filter((m) => m.category === category);
          return (
            <section key={category} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-semibold text-kaktus-text">
                  {category}
                </h2>
                <Badge variant="muted">{items.length} item</Badge>
              </div>

              <div className="space-y-2.5">
                {items.map((item) => (
                  <Link
                    key={item.id}
                    href={`/menu/${item.id}`}
                    className="block"
                  >
                    <Card className="hover:bg-kaktus-surface-hover transition-colors">
                      <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="relative h-14 w-14 overflow-hidden rounded-[12px] bg-kaktus-green-dark flex items-center justify-center shrink-0">
                            <MenuItemArtwork
                              id={item.id}
                              name={item.name}
                              category={item.category}
                              imageUrl={item.imageUrl}
                              sizes="56px"
                            />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-serif text-sm font-semibold text-kaktus-text truncate">
                              {item.name}
                            </p>
                            {item.description && (
                              <p className="text-xs text-kaktus-muted line-clamp-1">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-xs font-bold text-kaktus-text shrink-0">
                          {formatRupiah(item.price)}
                        </span>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}

        {/* Ulasan Pelanggan */}
        <section className="space-y-3 pt-2 border-t border-kaktus-border/60 md:col-span-2">
          <h2 className="font-serif text-lg font-semibold text-kaktus-text">
            Ulasan pelanggan
          </h2>
          {reviews.length > 0 ? (
            <div className="grid gap-2.5 md:grid-cols-2">
              {reviews.map((rev) => (
                <Card key={rev.id}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-kaktus-green">
                        {rev.user?.name ?? "Tamu Kaktus"}
                      </span>
                      <div className="flex items-center gap-0.5 text-kaktus-amber">
                        {Array.from({ length: rev.rating }).map((_, i) => (
                          <Star key={i} className="h-3 w-3 fill-kaktus-amber" />
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-kaktus-text leading-relaxed">
                      {rev.comment}
                    </p>
                    {rev.menuName && (
                      <p className="text-[10px] text-kaktus-muted">
                        {rev.menuName}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <p className="text-xs text-kaktus-muted">
              Belum ada ulasan yang tersedia.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
