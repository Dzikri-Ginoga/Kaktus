import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import { Coffee, Star } from "lucide-react";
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
    <div className="min-h-screen bg-kaktus-bg">
      <AppHeader
        rightLabel={session?.user?.name ?? "Login / Register"}
        rightHref={session?.user ? "/profil" : "/login"}
      />

      <div className="px-6 pt-4 pb-8 space-y-5">
        <BackButton label="Kembali ke Menu" />

        <div className="relative h-[220px] overflow-hidden rounded-[16px] border border-kaktus-border bg-gradient-to-br from-[#16291d] via-[#131d16] to-[#0d0d0d] flex items-center justify-center">
          {item.imageUrl ? (
            <Image
              src={item.imageUrl}
              alt={item.name}
              fill
              sizes="(max-width: 768px) 100vw, 720px"
              className="object-cover"
              priority
            />
          ) : (
            <Coffee className="h-12 w-12 text-kaktus-green/80" />
          )}
        </div>

        <div className="space-y-2">
          <Badge variant="success">{item.category}</Badge>
          <h1 className="font-serif text-[26px] font-semibold leading-tight text-kaktus-text">
            {item.name}
          </h1>
          <p className="text-lg font-bold text-kaktus-green">
            {formatRupiah(item.price)}
          </p>
          {item.description && (
            <p className="text-xs text-kaktus-muted leading-relaxed pt-1">
              {item.description}
            </p>
          )}
        </div>

        <Card>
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
                        {rev.user?.name ?? "Tamu Kaktus"}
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
        <Card>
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
