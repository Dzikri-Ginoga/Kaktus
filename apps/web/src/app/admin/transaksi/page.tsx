import { AdminRecordsPage } from "@/features/admin/components/AdminRecordsPage";

export default async function AdminTransaksiPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  return <AdminRecordsPage section="transaksi" page={page} />;
}
