"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Loader2, Plus } from "lucide-react";
import { ShiftAssignModal } from "./ShiftAssignModal";

export type ShiftWorkerOption = {
  id: string;
  name: string;
};

export type ShiftRoomOption = {
  id: string;
  name: string;
};

function toLocalDateKey(year: number, monthIndex: number, day: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function ShiftCalendar({
  workers,
  rooms,
  shiftCountsByDate = {},
}: {
  workers: ShiftWorkerOption[];
  rooms: ShiftRoomOption[];
  shiftCountsByDate?: Record<string, number>;
}) {
  const today = new Date();
  const todayKey = toLocalDateKey(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  const [viewDate, setViewDate] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [countsByDate, setCountsByDate] = useState<Record<string, number>>(
    () => shiftCountsByDate,
  );
  const [loadedMonths, setLoadedMonths] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (let offset = -1; offset <= 2; offset += 1) {
      const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
      initial.add(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      );
    }
    return initial;
  });
  const [loadingMonth, setLoadingMonth] = useState(false);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const currentMonthKey = `${year}-${String(month + 1).padStart(2, "0")}`;

  useEffect(() => {
    setCountsByDate((prev) => ({ ...prev, ...shiftCountsByDate }));
  }, [shiftCountsByDate]);

  useEffect(() => {
    if (loadedMonths.has(currentMonthKey)) return;
    let cancelled = false;
    setLoadingMonth(true);
    fetch(`/api/admin/shifts?month=${encodeURIComponent(currentMonthKey)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.counts === "object") {
          setCountsByDate((prev) => ({ ...prev, ...data.counts }));
          setLoadedMonths((prev) => {
            const next = new Set(prev);
            next.add(currentMonthKey);
            return next;
          });
        }
      })
      .catch(() => {
        // Biarkan tanpa crash; admin dapat berpindah bulan ulang
      })
      .finally(() => {
        if (!cancelled) setLoadingMonth(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentMonthKey, loadedMonths]);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Header starts on Monday ("Sen"): Mon=0 .. Sun=6
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;

  const cells: Array<number | null> = [
    ...Array<null>(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const monthName = viewDate.toLocaleString("id-ID", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-lg font-semibold capitalize">
            {monthName}
            {loadingMonth && (
              <Loader2 className="h-4 w-4 animate-spin text-kaktus-green" />
            )}
          </h2>
          <p className="text-xs text-kaktus-muted">
            Klik tanggal mana saja untuk menambah jadwal shift worker
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            type="button"
            onClick={() => setSelectedDate(new Date())}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Shift Hari Ini
          </Button>
          <Button
            size="sm"
            variant="outline"
            type="button"
            aria-label="Bulan sebelumnya"
            onClick={() => setViewDate(new Date(year, month - 1, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            type="button"
            aria-label="Bulan berikutnya"
            onClick={() => setViewDate(new Date(year, month + 1, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
          <div
            key={d}
            className="p-2 text-center text-xs font-semibold text-kaktus-muted"
          >
            {d}
          </div>
        ))}
        {cells.map((day, i) => {
          if (!day) {
            return (
              <div
                key={`empty-${i}`}
                className="min-h-[60px] rounded-xl bg-kaktus-surface-alt/40"
              />
            );
          }

          const dateKey = toLocalDateKey(year, month, day);
          const count = countsByDate[dateKey] ?? 0;
          const isToday = dateKey === todayKey;

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => setSelectedDate(new Date(year, month, day))}
              className={`flex min-h-[60px] flex-col items-center justify-between rounded-xl border p-2 text-center transition-colors hover:border-kaktus-green/60 hover:bg-kaktus-green-dark/40 ${
                isToday
                  ? "border-kaktus-green bg-kaktus-green-dark/30"
                  : "border-kaktus-border bg-kaktus-surface"
              }`}
            >
              <span
                className={`text-xs font-semibold ${
                  isToday ? "text-kaktus-green" : "text-kaktus-text"
                }`}
              >
                {day}
              </span>
              {count > 0 ? (
                <span className="mt-1 rounded-full bg-kaktus-green-dark px-2 py-0.5 text-[10px] font-medium text-kaktus-green">
                  {count} shift
                </span>
              ) : (
                <span className="mt-1 text-[10px] text-kaktus-muted/60">—</span>
              )}
            </button>
          );
        })}
      </div>

      {selectedDate && (
        <ShiftAssignModal
          workers={workers}
          rooms={rooms}
          date={selectedDate}
          onClose={() => {
            setSelectedDate(null);
            setLoadedMonths((prev) => {
              if (!prev.has(currentMonthKey)) return prev;
              const next = new Set(prev);
              next.delete(currentMonthKey);
              return next;
            });
          }}
        />
      )}
    </div>
  );
}
