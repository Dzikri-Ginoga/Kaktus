"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { X, Loader2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { createWorkerShiftAction } from "@/features/admin/actions/admin-actions";
import type { ShiftRoomOption, ShiftWorkerOption } from "./ShiftCalendar";

export function ShiftAssignModal({
  workers,
  rooms,
  date,
  onClose,
}: {
  workers: ShiftWorkerOption[];
  rooms: ShiftRoomOption[];
  date: Date;
  onClose: () => void;
}) {
  const router = useRouter();
  const [workerId, setWorkerId] = useState("");
  const [roomId, setRoomId] = useState<string | null>(null);
  const [shiftName, setShiftName] = useState("Shift 1");
  const [startsAt, setStartsAt] = useState("08:00");
  const [endsAt, setEndsAt] = useState("16:00");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const formattedDateLabel = date.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerId || !startsAt || !endsAt) {
      setError("Isi semua field yang diperlukan.");
      return;
    }

    setLoading(true);
    setError(null);

    const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const startsAtFull = new Date(`${dateStr}T${startsAt}:00+07:00`);
    const endsAtFull = new Date(`${dateStr}T${endsAt}:00+07:00`);

    const result = await createWorkerShiftAction({
      workerId,
      roomId: roomId || null,
      shiftName,
      startsAt: startsAtFull,
      endsAt: endsAtFull,
      notes: notes || undefined,
    });

    setLoading(false);

    if (!result.success) {
      setError(result.error);
      return;
    }

    setSuccess(true);
    router.refresh();
    setTimeout(() => {
      onClose();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-kaktus-border bg-kaktus-surface p-6 text-kaktus-text shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-semibold">Tambah Shift</h2>
            <p className="mt-0.5 text-xs text-kaktus-muted">
              {formattedDateLabel}
            </p>
          </div>
          <Button
            size="icon"
            variant="ghost"
            type="button"
            aria-label="Tutup modal"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="worker">Worker *</Label>
            <select
              id="worker"
              value={workerId}
              onChange={(e) => setWorkerId(e.target.value)}
              className="mt-1 flex h-10 w-full rounded-lg border border-kaktus-border bg-kaktus-bg px-3 text-sm text-kaktus-text focus:border-kaktus-green focus:outline-none"
            >
              <option value="">Pilih worker</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="room">Ruangan (Opsional)</Label>
            <select
              id="room"
              value={roomId || ""}
              onChange={(e) => setRoomId(e.target.value || null)}
              className="mt-1 flex h-10 w-full rounded-lg border border-kaktus-border bg-kaktus-bg px-3 text-sm text-kaktus-text focus:border-kaktus-green focus:outline-none"
            >
              <option value="">Patroli umum</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="shiftName">Nama Shift</Label>
            <Input
              id="shiftName"
              value={shiftName}
              onChange={(e) => setShiftName(e.target.value)}
              placeholder="Shift 1"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="startsAt">Jam Mulai *</Label>
              <Input
                id="startsAt"
                type="time"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="endsAt">Jam Selesai *</Label>
              <Input
                id="endsAt"
                type="time"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="notes">Catatan</Label>
            <Textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan shift"
              maxLength={500}
            />
          </div>

          {error && (
            <p className="rounded-lg border border-kaktus-danger/30 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
              {error}
            </p>
          )}

          {success && (
            <p className="flex items-center gap-1.5 rounded-lg border border-kaktus-green/30 bg-kaktus-green-dark p-3 text-xs text-kaktus-green">
              <Check className="h-3.5 w-3.5 shrink-0" />
              Shift berhasil ditambahkan
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={onClose}
              disabled={loading}
            >
              Batal
            </Button>
            <Button type="submit" className="flex-1" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                "Simpan"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
