import { AdminRecordsPage } from "@/features/admin/components/AdminRecordsPage";

const VALID_TABS = new Set(["booking", "fnb", "worker"]);
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; tab?: string; month?: string }>;
}) {
  const { range, tab, month } = await searchParams;
  const parsed = Number(range);
  const analyticsRangeDays =
    range !== undefined && [0, 7, 30, 90].includes(parsed) ? parsed : 30;
  const analyticsTab =
    tab && VALID_TABS.has(tab)
      ? (tab as "booking" | "fnb" | "worker")
      : "booking";
  const analyticsMonth = month && MONTH_PATTERN.test(month) ? month : undefined;

  return (
    <AdminRecordsPage
      section="analytics"
      analyticsRangeDays={analyticsRangeDays}
      analyticsTab={analyticsTab}
      analyticsMonth={analyticsMonth}
    />
  );
}
