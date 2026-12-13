"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { updateWorkerShiftAction } from "@/features/admin/actions/admin-actions";
import { BUSINESS_TIMEZONE } from "@/lib/time";

interface ShiftEditProps {
  shift: {
    id: string;
    workerId: string;
    roomId: string | null;
    shiftName: string;
    startsAt: string;
    endsAt: string;
    notes: string | null;
    hasReports: boolean;
  };
  workers: Array<{ id: string; name: string }>;
  rooms: Array<{ id: string; name: string }>;
}

function toJakartaDate(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function toJakartaTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: BUSINESS_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function ShiftEditButton({ shift, workers, rooms }: ShiftEditProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [workerId, setWorkerId] = useState(shift.workerId);
  const [roomId, setRoomId] = useState(shift.roomId ?? "");
  const [shiftName, setShiftName] = useState(shift.shiftName);
  const [date, setDate] = useState(() => toJakartaDate(shift.startsAt));
  const [startTime, setStartTime] = useState(() =>
    toJakartaTime(shift.startsAt),
  );
  const [endTime, setEndTime] = useState(() => toJakartaTime(shift.endsAt));
  const [notes, setNotes] = useState(shift.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const startsAt = new Date(`${date}T${startTime}:00+07:00`);
    const endsAt = new Date(`${date}T${endTime}:00+07:00`);

    startTransition(async () => {
      const res = await updateWorkerShiftAction({
        shiftId: shift.id,
        workerId,
        roomId: roomId || undefined,
        shiftName,
        startsAt,
        endsAt,
        notes: notes || undefined,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="h-8 px-2 text-xs"
      >
        <Pencil className="mr-1 h-3 w-3" />
        Edit
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-kaktus-border bg-kaktus-surface p-5 shadow-2xl space-y-4 text-left">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-semibold">Edit Shift</h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-kaktus-muted hover:text-kaktus-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {shift.hasReports && (
              <p className="rounded-lg border border-kaktus-amber/40 bg-kaktus-amber-dark/60 p-2.5 text-xs text-kaktus-amber">
                Shift ini sudah memiliki laporan monitoring. Worker, ruangan,
                dan jam tidak dapat diubah (hanya nama shift & catatan).
              </p>
            )}

            <form onSubmit={submit} className="space-y-3">
              <div>
                <Label className="text-xs">Worker</Label>
                <select
                  value={workerId}
                  disabled={shift.hasReports}
                  onChange={(e) => setWorkerId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-sm disabled:opacity-60"
                >
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-xs">Ruangan (Opsional)</Label>
                <select
                  value={roomId}
                  disabled={shift.hasReports}
                  onChange={(e) => setRoomId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-sm disabled:opacity-60"
                >
                  <option value="">Umum / Patroli</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-xs">Nama Shift</Label>
                <Input
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs">Tanggal</Label>
                  <Input
                    type="date"
                    value={date}
                    disabled={shift.hasReports}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label className="text-xs">Mulai</Label>
                  <Input
                    type="time"
                    value={startTime}
                    disabled={shift.hasReports}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label className="text-xs">Selesai</Label>
                  <Input
                    type="time"
                    value={endTime}
                    disabled={shift.hasReports}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs">Catatan</Label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              {error && <p className="text-xs text-kaktus-danger">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" size="sm" disabled={pending}>
                  {pending ? "Menyimpan..." : "Simpan Shift"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
