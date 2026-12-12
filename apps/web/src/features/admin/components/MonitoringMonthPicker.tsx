"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

type MonitoringMonthPickerProps = {
  month?: string;
};

export function MonitoringMonthPicker({ month }: MonitoringMonthPickerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function navigateToMonth(nextMonth: string) {
    startTransition(() => {
      if (!nextMonth) {
        router.push("/admin/monitoring");
        return;
      }
      const params = new URLSearchParams({ month: nextMonth });
      router.push(`/admin/monitoring?${params.toString()}`);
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
