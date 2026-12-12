import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { AppHeader } from "@/components/shared/AppHeader";
import { ReviewsPageContent } from "@/features/history/components/ReviewsPageContent";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ulasan Pelanggan Kaktus Coffee Place Yogyakarta",
  description:
    "Baca ulasan pelanggan tentang menu, kopi, dan ruang meeting Kaktus Coffee Place di Condongcatur, Sleman, Yogyakarta.",
};

export default async function ReviewsPage() {
  const [session, rows, ratingGroups] = await Promise.all([
    auth(),
    db.review.findMany({
      where: { isPublished: true },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { user: { select: { name: true } } },
    }),
    db.review.groupBy({
      by: ["rating"],
      where: { isPublished: true },
      _count: { rating: true },
    }),
  ]);
  const reviews = rows.map((review) => ({
    id: review.id,
    name: review.reviewerName ?? review.user?.name ?? "Tamu Kaktus",
    rating: review.rating,
    comment: review.comment,
    item: review.menuName,
    category: review.category || (review.bookingId ? "ruangan" : "menu"),
    createdAt: review.createdAt.toISOString(),
  }));
  const countByRating = new Map<number, number>();
  for (const group of ratingGroups) {
    countByRating.set(group.rating, group._count.rating);
  }
  const counts = [1, 2, 3, 4, 5].map(
    (rating) => countByRating.get(rating) ?? 0,
  );
  const ratingCount = counts.reduce((sum, c) => sum + c, 0);
  const ratingSum = counts.reduce((sum, c, idx) => sum + c * (idx + 1), 0);
  const ratingAverage = ratingCount > 0 ? ratingSum / ratingCount : 0;
  const jsonLd =
    ratingCount > 0
      ? {
          "@context": "https://schema.org",
          "@type": "CafeOrCoffeeShop",
          name: "Kaktus Coffee Place",
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: ratingAverage.toFixed(1),
            reviewCount: ratingCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : null;

  return (
    <div className="min-h-screen bg-kaktus-bg">
      <AppHeader
        rightLabel={session?.user?.name ?? "Login / Register"}
        rightHref={session?.user ? "/profil" : "/login"}
      />
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <ReviewsPageContent
        reviews={reviews}
        ratingAverage={ratingAverage}
        ratingCount={ratingCount}
        counts={counts}
      />
    </div>
  );
}
