"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { createManualBookingAction } from "@/features/admin/actions/admin-actions";

export function ManualBookingForm({
  rooms,
}: {
  rooms: { id: string; name: string; hourlyRate: number }[];
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [pending, startTransition] = useTransition();
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [startsAt, setStartsAt] = useState("10:00");
  const [endsAt, setEndsAt] = useState("12:00");
  const [total, setTotal] = useState(String((rooms[0]?.hourlyRate ?? 0) * 2));
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    startTransition(async () => {
      const res = await createManualBookingAction({
        guestName,
        guestPhone,
        guestEmail,
        roomId,
        date,
        startsAt,
        endsAt,
        total: Number(total || 0),
        notes,
      });
      if (!res.success) {
        setMsg({ ok: false, text: res.error });
        return;
      }
      setMsg({ ok: true, text: `Booking offline dibuat (${res.code})` });
      setGuestName("");
      setGuestPhone("");
      setGuestEmail("");
      setNotes("");
    });
  };

  return (
    <form
      onSubmit={onSubmit}
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      <div>
        <Label>Nama tamu *</Label>
        <Input
          required
          value={guestName}
          onChange={(e) => setGuestName(e.target.value)}
          placeholder="Nama pemesan"
        />
      </div>
      <div>
        <Label>No. WhatsApp *</Label>
        <Input
          required
          value={guestPhone}
          onChange={(e) => setGuestPhone(e.target.value)}
          placeholder="0812..."
        />
      </div>
      <div>
        <Label>Email (opsional)</Label>
        <Input
          type="email"
          value={guestEmail}
          onChange={(e) => setGuestEmail(e.target.value)}
          placeholder="email@domain.com"
        />
      </div>
      <div>
        <Label>Ruangan *</Label>
        <select
          value={roomId}
          onChange={(e) => setRoomId(e.target.value)}
          className="flex h-12 w-full rounded-[12px] border border-kaktus-border bg-kaktus-surface-alt px-3.5 text-sm text-kaktus-text"
        >
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label>Tanggal *</Label>
        <Input
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div>
        <Label>Mulai (WIB) *</Label>
        <Input
          type="time"
          required
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
        />
      </div>
      <div>
        <Label>Selesai (WIB) *</Label>
        <Input
          type="time"
          required
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
        />
      </div>
      <div>
        <Label>Total (Rp) *</Label>
        <Input
          type="number"
          min={0}
          required
          value={total}
          onChange={(e) => setTotal(e.target.value)}
        />
      </div>
      <div className="sm:col-span-2 xl:col-span-3">
        <Label>Catatan</Label>
        <Input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Catatan booking offline"
        />
      </div>
      <div className="flex items-end">
        <Button
          type="submit"
          className="w-full"
          disabled={pending || !rooms.length}
        >
          {pending ? "Menyimpan..." : "Simpan Booking"}
        </Button>
      </div>
      {msg && (
        <p
          className={`sm:col-span-2 xl:col-span-4 text-xs ${msg.ok ? "text-kaktus-green" : "text-kaktus-danger"}`}
        >
          {msg.text}
        </p>
      )}
    </form>
  );
}
