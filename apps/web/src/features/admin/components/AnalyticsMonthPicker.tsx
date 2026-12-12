"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

type MonthOption = {
  value: string;
  label: string;
};

type AnalyticsMonthPickerProps = {
  period: string;
  availableMonths: MonthOption[];
  tab: string;
  range: number;
};

export function AnalyticsMonthPicker({
  period,
  availableMonths,
  tab,
  range,
}: AnalyticsMonthPickerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // availableMonths is sorted newest -> oldest (index 0 = current month)
  const currentIndex = availableMonths.findIndex((m) => m.value === period);
  const prevMonth =
    currentIndex >= 0 && currentIndex < availableMonths.length - 1
      ? availableMonths[currentIndex + 1]
      : null;
  const nextMonth = currentIndex > 0 ? availableMonths[currentIndex - 1] : null;

  function navigateToMonth(targetMonth: string) {
    if (!targetMonth || targetMonth === period) return;
    const params = new URLSearchParams({
      month: targetMonth,
      tab,
      range: String(range),
    });
    startTransition(() => {
      router.push(`/admin/analytics?${params.toString()}`);
    });
  }

  return (
    <div
      className="inline-flex items-center gap-1 rounded-xl border border-kaktus-border bg-kaktus-surface p-1"
      aria-label="Pilih periode bulan"
    >
      <button
        type="button"
        onClick={() => prevMonth && navigateToMonth(prevMonth.value)}
        disabled={!prevMonth || isPending}
        title={
          prevMonth
            ? `Bulan sebelumnya (${prevMonth.label})`
            : "Batas periode terlama"
        }
        aria-label="Bulan sebelumnya"
        className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-medium text-kaktus-text transition hover:bg-kaktus-bg disabled:cursor-not-allowed disabled:opacity-40"
      >
        ‹
      </button>

      <select
        aria-label="Periode bulan"
        value={period}
        disabled={isPending}
        onChange={(e) => navigateToMonth(e.target.value)}
        className="h-8 cursor-pointer rounded-lg bg-transparent px-2 text-xs font-medium text-kaktus-text focus:outline-none disabled:opacity-60"
      >
        {availableMonths.map((option) => (
          <option
            key={option.value}
            value={option.value}
            className="bg-kaktus-surface text-kaktus-text"
          >
            {option.label}
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={() => nextMonth && navigateToMonth(nextMonth.value)}
        disabled={!nextMonth || isPending}
        title={
          nextMonth
            ? `Bulan berikutnya (${nextMonth.label})`
            : "Sudah di bulan berjalan"
        }
        aria-label="Bulan berikutnya"
        className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-medium text-kaktus-text transition hover:bg-kaktus-bg disabled:cursor-not-allowed disabled:opacity-40"
      >
        ›
      </button>
    </div>
  );
}
