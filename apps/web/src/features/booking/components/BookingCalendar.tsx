"use client";

import React, { useMemo } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface BookingCalendarProps {
  visibleMonth: string; // YYYY-MM
  selectedDate: string; // YYYY-MM-DD
  minDate: string; // YYYY-MM-DD (today in Asia/Jakarta)
  bookedDates: Record<string, number>;
  isLoadingMonth?: boolean;
  onSelectDate: (dateStr: string) => void;
  onChangeMonth: (nextMonth: string) => void;
}

const WEEKDAY_LABELS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function shiftMonth(monthStr: string, delta: number): string {
  const [yStr, mStr] = monthStr.split("-");
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function formatMonthTitle(monthStr: string): string {
  const d = new Date(`${monthStr}-01T12:00:00+07:00`);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    month: "long",
    year: "numeric",
  }).format(d);
}

interface CalendarCell {
  dateStr: string | null;
  dayNum: number | null;
}

function buildMonthGrid(monthStr: string): CalendarCell[] {
  const [yStr, mStr] = monthStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr); // 1..12

  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // Konversi Minggu=0..Sabtu=6 menjadi Senin=0..Minggu=6
  const startOffset = (firstDay.getUTCDay() + 6) % 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push({ dateStr: null, dayNum: null });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({ dateStr, dayNum: day });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dateStr: null, dayNum: null });
  }
  return cells;
}

export function BookingCalendar({
  visibleMonth,
  selectedDate,
  minDate,
  bookedDates,
  isLoadingMonth = false,
  onSelectDate,
  onChangeMonth,
}: BookingCalendarProps) {
  const minMonth = minDate.slice(0, 7);
  const canGoPrev = visibleMonth > minMonth;
  const cells = useMemo(() => buildMonthGrid(visibleMonth), [visibleMonth]);

  const handleGoToday = () => {
    if (visibleMonth !== minMonth) {
      onChangeMonth(minMonth);
    }
    onSelectDate(minDate);
  };

  return (
    <div className="rounded-[18px] border border-kaktus-border bg-kaktus-surface p-3.5 space-y-3">
      {/* Header Bulan & Navigasi */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-semibold text-kaktus-text capitalize truncate">
            {formatMonthTitle(visibleMonth)}
          </span>
          {isLoadingMonth && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-kaktus-green shrink-0" />
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {selectedDate !== minDate || visibleMonth !== minMonth ? (
            <button
              type="button"
              onClick={handleGoToday}
              className="rounded-lg border border-kaktus-border bg-kaktus-bg px-2.5 py-1 text-[11px] font-medium text-kaktus-green hover:bg-kaktus-surface-hover transition-colors"
            >
              Hari ini
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(visibleMonth, -1))}
            disabled={!canGoPrev}
            aria-label="Bulan sebelumnya"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-kaktus-border bg-kaktus-bg text-kaktus-green hover:bg-kaktus-surface-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(visibleMonth, 1))}
            aria-label="Bulan berikutnya"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-kaktus-border bg-kaktus-bg text-kaktus-green hover:bg-kaktus-surface-hover transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Header Nama Hari (Sen - Min) */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_LABELS.map((label) => (
          <span
            key={label}
            className="py-1 text-[11px] font-medium text-kaktus-muted"
          >
            {label}
          </span>
        ))}
      </div>

      {/* Grid Tanggal */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          if (!cell.dateStr || cell.dayNum === null) {
            return <div key={`empty-${idx}`} className="h-10" />;
          }

          const isPast = cell.dateStr < minDate;
          const isToday = cell.dateStr === minDate;
          const isSelected = cell.dateStr === selectedDate;
          const bookingCount = bookedDates[cell.dateStr] ?? 0;

          return (
            <button
              key={cell.dateStr}
              type="button"
              disabled={isPast}
              onClick={() => onSelectDate(cell.dateStr!)}
              aria-label={`Pilih tanggal ${cell.dateStr}`}
              aria-pressed={isSelected}
              className={cn(
                "relative flex h-10 flex-col items-center justify-center rounded-[12px] text-xs transition-all",
                isPast && "text-kaktus-muted/40 cursor-not-allowed opacity-45",
                !isPast &&
                  !isSelected &&
                  "text-kaktus-text hover:bg-kaktus-surface-hover",
                isToday &&
                  !isSelected &&
                  "ring-1 ring-kaktus-green/70 font-semibold text-kaktus-green",
                isSelected &&
                  "bg-[#0e6b3b] text-kaktus-text font-semibold shadow-[0_0_12px_rgba(21,128,61,0.25)]",
              )}
            >
              <span>{cell.dayNum}</span>
              {bookingCount > 0 && !isPast && (
                <span
                  title={`${bookingCount} slot ruangan terisi`}
                  className={cn(
                    "mt-0.5 h-1.5 w-1.5 rounded-full",
                    isSelected ? "bg-amber-300" : "bg-kaktus-amber",
                  )}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-kaktus-border/60 pt-2.5 text-[11px] text-kaktus-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#0e6b3b]" />
          Dipilih
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm ring-1 ring-kaktus-green/80" />
          Hari ini
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-kaktus-amber" />
          Ada booking
        </span>
      </div>
    </div>
  );
}
