"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

type MonitoringMonthPickerProps = {
  month?: string;
  status?: string;
};

export function MonitoringMonthPicker({
  month,
  status,
}: MonitoringMonthPickerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function navigateToMonth(nextMonth: string) {
    startTransition(() => {
      const params = new URLSearchParams();
      if (nextMonth) params.set("month", nextMonth);
      if (status) params.set("status", status);
      const query = params.toString();
      router.push(query ? `/admin/monitoring?${query}` : "/admin/monitoring");
    });
  }

  return (
    <div className="inline-flex items-center gap-2 rounded-xl border border-kaktus-border bg-kaktus-surface p-1.5">
      <label
        htmlFor="monitoring-month-picker"
        className="pl-1.5 text-xs font-medium text-kaktus-muted"
      >
        Bulan:
      </label>
      <input
        id="monitoring-month-picker"
        type="month"
        aria-label="Filter laporan monitoring berdasarkan bulan"
        value={month ?? ""}
        disabled={isPending}
        onChange={(e) => navigateToMonth(e.target.value)}
        className="h-8 rounded-lg border border-kaktus-border bg-kaktus-bg px-2.5 text-xs font-medium text-kaktus-text focus:outline-none disabled:opacity-60"
      />
      {month && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => navigateToMonth("")}
          className="h-8 rounded-lg px-2.5 text-xs font-medium text-kaktus-muted transition hover:bg-kaktus-bg hover:text-kaktus-text disabled:opacity-50"
        >
          Semua
        </button>
      )}
    </div>
  );
}
