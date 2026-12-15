import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Star } from "lucide-react";
import { MenuItemArtwork } from "@/components/shared/MenuItemArtwork";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { BackButton } from "@/components/shared/BackButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatRupiah } from "@/lib/money";
import { getMenuItemById } from "@/features/history/queries/customer-queries";
import { ReviewForm } from "@/features/history/components/ReviewForm";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function MenuDetailPage({ params }: PageProps) {
  const { id } = await params;
  const [session, result] = await Promise.all([auth(), getMenuItemById(id)]);

  if (!result) {
    notFound();
  }

  const { item, reviews } = result;

  return (
    <div className="min-h-[100dvh]">
      <AppHeader
        rightLabel={session?.user?.name ?? "Masuk"}
        rightHref={session?.user ? "/profil" : "/login"}
      />

      <div className="mx-auto w-full max-w-[1200px] px-6 pt-4 pb-8 space-y-5 md:px-8 md:pt-6 md:pb-10 md:grid md:grid-cols-2 md:items-start md:gap-6 md:space-y-0 xl:gap-8">
        <div className="md:col-span-2">
          <BackButton label="Kembali ke Menu" />
        </div>

        <div className="relative flex h-[220px] items-center justify-center overflow-hidden rounded-[16px] border border-kaktus-border bg-kaktus-surface-alt md:h-[360px] xl:h-[440px]">
          <MenuItemArtwork
            id={item.id}
            name={item.name}
            category={item.category}
            imageUrl={item.imageUrl}
            sizes="(max-width: 767px) 100vw, 720px"
          />
        </div>

        <div className="space-y-2">
          <Badge variant="success">{item.category.replaceAll("_", " ")}</Badge>
          <h1 className="font-serif text-[26px] font-semibold leading-tight text-kaktus-text">
            {item.name}
          </h1>
          <p className="text-lg font-semibold tabular-nums text-kaktus-green">
            {formatRupiah(item.price)}
          </p>
          {item.description && (
            <p className="text-xs text-kaktus-muted leading-relaxed pt-1">
              {item.description}
            </p>
          )}
        </div>

        <Card className="md:col-span-2 xl:col-span-1">
          <CardContent className="p-4 space-y-3">
            <h2 className="font-serif text-base font-semibold text-kaktus-text">
              Ulasan untuk menu ini
            </h2>
            {reviews.length > 0 ? (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="border-t border-kaktus-border/60 pt-3 first:border-0 first:pt-0 space-y-1.5"
                  >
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
                    <p className="text-xs text-kaktus-text">{rev.comment}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-kaktus-muted">
                Belum ada ulasan untuk menu ini. Jadilah yang pertama!
              </p>
            )}
          </CardContent>
        </Card>

        {/* Form Beri Ulasan */}
        <Card className="md:col-span-2 xl:col-span-1">
          <CardContent className="p-4 space-y-3">
            <h2 className="font-serif text-base font-semibold text-kaktus-text">
              Beri ulasan
            </h2>
            {session?.user ? (
              <ReviewForm menuName={item.name} />
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-kaktus-muted">
                  Masuk akun terlebih dahulu untuk menulis ulasan menu.
                </p>
                <Link href="/login" className="block">
                  <Button variant="secondary" className="w-full">
                    Login untuk Memberi Ulasan
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
