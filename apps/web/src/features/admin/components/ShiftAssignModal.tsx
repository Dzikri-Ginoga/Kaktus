"use client";

import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { createWorkerShiftAction } from "@/features/admin/actions/admin-actions";
import type { User, Room } from "@prisma/client";

export function ShiftAssignModal({
  workers,
  rooms,
  date,
  onClose,
}: {
  workers: User[];
  rooms: Room[];
  date: Date;
  onClose: () => void;
}) {
  const [workerId, setWorkerId] = useState("");
  const [roomId, setRoomId] = useState<string | null>(null);
  const [shiftName, setShiftName] = useState("Shift 1");
  const [startsAt, setStartsAt] = useState("08:00");
  const [endsAt, setEndsAt] = useState("16:00");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerId || !startsAt || !endsAt) {
      setError("Isi semua field yang diperlukan.");
      return;
    }

    setLoading(true);
    setError(null);

    const dateStr = date.toISOString().split("T")[0];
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
    setTimeout(() => {
      onClose();
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-lg dark:bg-kaktus-surface">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-semibold text-lg">Tambah Shift</h2>
          <Button size="icon" variant="ghost" onClick={onClose}>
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
              className="flex h-10 w-full rounded-lg border border-kaktus-border bg-white px-3 text-sm"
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
              className="flex h-10 w-full rounded-lg border border-kaktus-border bg-white px-3 text-sm"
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
            <p className="rounded-lg border border-kaktus-green/30 bg-kaktus-green-dark p-3 text-xs text-kaktus-green">
              ✓ Shift berhasil ditambahkan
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
                  <Loader2 className="h-4 w-4 animate-spin" />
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
