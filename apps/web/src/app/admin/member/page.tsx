import { AdminRecordsPage } from "@/features/admin/components/AdminRecordsPage";

export default async function AdminMemberPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const memberQuery = params.q?.trim() || undefined;
  return (
    <AdminRecordsPage section="member" page={page} memberQuery={memberQuery} />
  );
}
