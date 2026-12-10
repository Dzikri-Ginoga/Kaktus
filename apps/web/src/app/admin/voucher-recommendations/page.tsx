import { connection } from "next/server";
import { VoucherRecommendations } from "@/features/admin/components/VoucherRecommendations";
import { getAdminVoucherRecommendations } from "@/features/admin/queries/admin-queries";
import { summarizeUnclassifiedItems } from "@/features/admin/config/transaction-voucher";

export default async function AdminVoucherRecommendationsPage() {
  await connection();
  const { recommendations, segments, pending, saleItems } =
    await getAdminVoucherRecommendations();
  const unclassifiedSummary = summarizeUnclassifiedItems(
    saleItems.map((item) => ({ ...item, category: item.menuItem.category })),
  );
  return (
    <VoucherRecommendations
      rows={recommendations.map((row) => ({
        id: row.id,
        segmentLabel: row.segmentLabel,
        predictedBehavior: row.predictedBehavior,
        confidence: row.confidence,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
        user: row.user,
        sale: row.sale
          ? { ...row.sale, createdAt: row.sale.createdAt.toISOString() }
          : null,
      }))}
      segmentCounts={segments.map((row) => ({
        segment: row.segmentLabel,
        count: row._count._all,
      }))}
      pending={pending}
      unclassifiedSummary={unclassifiedSummary}
    />
  );
}
