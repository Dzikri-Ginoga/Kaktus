import { AdminRecordsPage } from "@/features/admin/components/AdminRecordsPage";

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export default async function AdminMonitoringPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; status?: string }>;
}) {
  const { month, status } = await searchParams;
  const monitoringMonth =
    month && MONTH_PATTERN.test(month) ? month : undefined;
  const monitoringStatus = status?.trim() || undefined;

  return (
    <AdminRecordsPage
      section="monitoring"
      monitoringMonth={monitoringMonth}
      monitoringStatus={monitoringStatus}
    />
  );
}
