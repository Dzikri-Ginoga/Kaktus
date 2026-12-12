import type { Metadata } from "next";
import { ReviewsPageContent } from "@/features/history/components/ReviewsPageContent";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ulasan Pelanggan Kaktus Coffee Place Solo",
  description:
    "Baca ulasan pelanggan tentang menu, kopi, dan ruang meeting Kaktus Coffee Place Solo.",
};

export default async function ReviewsPage() {
  const rows = await db.review.findMany({
    where: { isPublished: true },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true } } },
  });
  const reviews = rows.map((review) => ({
    id: review.id,
    name: review.reviewerName ?? review.user?.name ?? "Tamu Kaktus",
    rating: review.rating,
    comment: review.comment,
    item: review.menuName,
    category: review.category || (review.bookingId ? "ruangan" : "menu"),
    createdAt: review.createdAt.toISOString(),
  }));
  const ratingCount = reviews.length;
  const ratingAverage = ratingCount
    ? reviews.reduce((sum, review) => sum + review.rating, 0) / ratingCount
    : 0;
  const counts = [1, 2, 3, 4, 5].map(
    (rating) => reviews.filter((review) => review.rating === rating).length,
  );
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
    <>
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
    </>
  );
}
