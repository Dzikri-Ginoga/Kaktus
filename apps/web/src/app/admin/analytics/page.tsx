import { AdminRecordsPage } from "@/features/admin/components/AdminRecordsPage";

const VALID_TABS = new Set(["booking", "fnb", "worker"]);

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; tab?: string }>;
}) {
  const { range, tab } = await searchParams;
  const parsed = Number(range);
  const analyticsRangeDays =
    range !== undefined && [0, 7, 30, 90].includes(parsed) ? parsed : 30;
  const analyticsTab =
    tab && VALID_TABS.has(tab)
      ? (tab as "booking" | "fnb" | "worker")
      : "booking";

  return (
    <AdminRecordsPage
      section="analytics"
      analyticsRangeDays={analyticsRangeDays}
      analyticsTab={analyticsTab}
    />
  );
}
