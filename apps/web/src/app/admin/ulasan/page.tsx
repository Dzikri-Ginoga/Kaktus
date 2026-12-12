import { AdminRecordsPage } from "@/features/admin/components/AdminRecordsPage";

export default async function AdminUlasanPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const { filter } = await searchParams;
  const reviewFilter =
    filter === "published" || filter === "hidden" ? filter : "all";
  return <AdminRecordsPage section="ulasan" reviewFilter={reviewFilter} />;
}
