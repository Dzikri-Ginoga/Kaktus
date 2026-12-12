import React from "react";
import { Star } from "lucide-react";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { Card, CardContent } from "@/components/ui/card";
import { getMenuCatalog } from "@/features/history/queries/customer-queries";
import { MenuCatalogClient } from "@/features/history/components/MenuCatalogClient";

export const dynamic = "force-dynamic";

type MenuPageProps = {
  searchParams: Promise<{ category?: string }>;
};

export default async function MenuPage({ searchParams }: MenuPageProps) {
  const [{ category: requestedCategory }, session, { menuItems, reviews }] =
    await Promise.all([searchParams, auth(), getMenuCatalog()]);

  return (
    <div className="min-h-screen bg-kaktus-bg">
      <AppHeader
        rightLabel={session?.user?.name ?? "Login / Register"}
        rightHref={session?.user ? "/profil" : "/login"}
      />

      <div className="mx-auto w-full max-w-[1440px] px-6 pt-4 pb-8 space-y-6 md:px-8 md:pt-6 md:pb-10 md:grid md:grid-cols-2 md:items-start md:gap-6 md:space-y-0 xl:px-12 xl:gap-8">
        <MenuCatalogClient
          menuItems={menuItems}
          initialCategory={requestedCategory}
        />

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
                        {rev.user?.name ?? rev.reviewerName ?? "Tamu Kaktus"}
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
