"use client";

import { useMemo, useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MenuSuggestionInput,
  type MenuSuggestionOption,
} from "@/features/admin/components/MenuSuggestionInput";
import { createManualBookingAction } from "@/features/admin/actions/admin-actions";
import { formatRupiah } from "@/lib/money";
import { validateRoomCombination } from "@/lib/room-rules";
import {
  calculateBookingTotals,
  FNB_SERVICE_LABELS,
  type FnbServiceModeValue,
} from "@/lib/booking-pricing";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type SupportedPaymentMethod,
} from "@/lib/booking-policy";

interface RoomOption {
  id: string;
  slug: string;
  name: string;
  hourlyRate: number;
  capacity: number;
}

interface AddonOption {
  id: string;
  name: string;
  price: number;
}

interface FnbPackageOption {
  id: string;
  name: string;
  pricePerPerson: number;
  description: string | null;
}

interface ManualFnbDraft {
  itemName: string;
  unitPrice: number;
  quantity: number;
  notes: string;
}

function defaultPaidAtLocal(): string {
  const now = new Date();
  const jakartaOffsetMs = 7 * 60 * 60 * 1000;
  const local = new Date(now.getTime() + jakartaOffsetMs);
  return local.toISOString().slice(0, 16);
}

export function ManualBookingForm({
  rooms,
  addons,
  fnbPackages,
  menuItems,
}: {
  rooms: RoomOption[];
  addons: AddonOption[];
  fnbPackages: FnbPackageOption[];
  menuItems: MenuSuggestionOption[];
}) {
  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>(() =>
    rooms[0] ? [rooms[0].id] : [],
  );
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestCount, setGuestCount] = useState("");
  const [date, setDate] = useState("");
  const [startsAt, setStartsAt] = useState("10:00");
  const [endsAt, setEndsAt] = useState("12:00");
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});
  const [fnbPkgQty, setFnbPkgQty] = useState<Record<string, number>>({});
  const [manualFnbItems, setManualFnbItems] = useState<ManualFnbDraft[]>([]);
  const [fnbServiceMode, setFnbServiceMode] =
    useState<FnbServiceModeValue>("NONE");
  const [paymentMethod, setPaymentMethod] =
    useState<SupportedPaymentMethod>("CASH");
  const [paidAt, setPaidAt] = useState<string>(defaultPaidAtLocal);
  const [notes, setNotes] = useState("");
  const [useManualTotal, setUseManualTotal] = useState(false);
  const [manualTotalInput, setManualTotalInput] = useState("0");
  const [manualTotalReason, setManualTotalReason] = useState("");
  const [manualFingerprint, setManualFingerprint] = useState<string | null>(
    null,
  );
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const selectedRooms = useMemo(
    () => rooms.filter((r) => selectedRoomIds.includes(r.id)),
    [rooms, selectedRoomIds],
  );

  const comboCheck = useMemo(() => {
    if (selectedRooms.length === 0) {
      return { valid: false, error: "Pilih minimal 1 ruangan." };
    }
    return validateRoomCombination(selectedRooms.map((r) => r.slug));
  }, [selectedRooms]);

  const durationHours = useMemo(() => {
    if (!startsAt || !endsAt) return 0;
    const [sh, sm] = startsAt.split(":").map(Number);
    const [eh, em] = endsAt.split(":").map(Number);
    const diff = (eh * 60 + em - (sh * 60 + sm)) / 60;
    return diff > 0 ? diff : 0;
  }, [startsAt, endsAt]);

  const totals = useMemo(() => {
    const roomSubtotal = Math.round(
      selectedRooms.reduce((sum, r) => sum + r.hourlyRate, 0) * durationHours,
    );
    const addonSubtotal = addons.reduce(
      (sum, a) => sum + a.price * (addonQty[a.id] ?? 0),
      0,
    );
    const fnbLineItems = [
      ...fnbPackages
        .filter((p) => (fnbPkgQty[p.id] ?? 0) > 0)
        .map((p) => ({
          unitPrice: p.pricePerPerson,
          quantity: fnbPkgQty[p.id] ?? 0,
        })),
      ...manualFnbItems.map((m) => ({
        unitPrice: Math.max(0, Number(m.unitPrice) || 0),
        quantity: Math.max(1, Number(m.quantity) || 1),
      })),
    ];
    return calculateBookingTotals({
      roomSubtotal,
      addonSubtotal,
      fnbItems: fnbLineItems,
      fnbServiceMode,
      discount: 0,
    });
  }, [
    selectedRooms,
    durationHours,
    addons,
    addonQty,
    fnbPackages,
    fnbPkgQty,
    manualFnbItems,
    fnbServiceMode,
  ]);

  const currentFingerprint = useMemo(
    () =>
      JSON.stringify({
        roomIds: [...selectedRoomIds].sort(),
        date,
        startsAt,
        endsAt,
        addons: Object.entries(addonQty)
          .filter(([, q]) => q > 0)
          .sort(),
        fnbPackages: Object.entries(fnbPkgQty)
          .filter(([, q]) => q > 0)
          .sort(),
        manualFnbItems: manualFnbItems.map((m) => [
          m.itemName,
          m.unitPrice,
          m.quantity,
        ]),
        fnbServiceMode,
      }),
    [
      selectedRoomIds,
      date,
      startsAt,
      endsAt,
      addonQty,
      fnbPkgQty,
      manualFnbItems,
      fnbServiceMode,
    ],
  );
  const manualItemsChanged =
    useManualTotal &&
    manualFingerprint !== null &&
    currentFingerprint !== manualFingerprint;
  const effectiveTotal = useManualTotal
    ? Math.max(0, Math.round(Number(manualTotalInput) || 0))
    : totals.total;

  const toggleRoom = (roomId: string) => {
    const clicked = rooms.find((r) => r.id === roomId);
    if (!clicked) return;
    if (selectedRoomIds.includes(roomId)) {
      setSelectedRoomIds((prev) => prev.filter((id) => id !== roomId));
      return;
    }
    const hasGkr = selectedRooms.some((r) => r.slug === "gkr");
    if (clicked.slug === "gkr" || hasGkr) {
      setSelectedRoomIds([roomId]);
      return;
    }
    setSelectedRoomIds((prev) => [...prev, roomId]);
  };

  const addManualFnbRow = () => {
    setManualFnbItems((prev) => [
      ...prev,
      { itemName: "", unitPrice: 0, quantity: 1, notes: "" },
    ]);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!comboCheck.valid) {
      setMessage({
        type: "err",
        text: comboCheck.error ?? "Kombinasi ruangan tidak valid.",
      });
      return;
    }
    if (durationHours <= 0) {
      setMessage({
        type: "err",
        text: "Jam selesai harus lebih besar dari jam mulai.",
      });
      return;
    }

    startTransition(async () => {
      const res = await createManualBookingAction({
        guestName,
        guestPhone,
        guestEmail,
        guestCount: guestCount ? Number(guestCount) : undefined,
        roomIds: selectedRoomIds,
        date,
        startsAt,
        endsAt,
        addons: Object.entries(addonQty)
          .filter(([, qty]) => qty > 0)
          .map(([addonId, quantity]) => ({ addonId, quantity })),
        fnbPackages: Object.entries(fnbPkgQty)
          .filter(([, qty]) => qty > 0)
          .map(([fnbPackageId, quantity]) => ({ fnbPackageId, quantity })),
        manualFnbItems: manualFnbItems
          .filter((m) => m.itemName.trim().length > 0)
          .map((m) => ({
            itemName: m.itemName.trim(),
            unitPrice: Math.max(0, Math.round(Number(m.unitPrice) || 0)),
            quantity: Math.max(1, Math.round(Number(m.quantity) || 1)),
            notes: m.notes.trim() || undefined,
          })),
        fnbServiceMode,
        manualTotal: useManualTotal
          ? Math.max(0, Math.round(Number(manualTotalInput) || 0))
          : null,
        manualTotalReason: useManualTotal ? manualTotalReason.trim() : null,
        paymentMethod,
        paidAt: paidAt ? `${paidAt}:00+07:00` : undefined,
        notes,
      });
      if (!res.success) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setMessage({
        type: "ok",
        text: `Booking offline dibuat & lunas (${paymentMethod}): ${res.code}`,
      });
      setGuestName("");
      setGuestPhone("");
      setGuestEmail("");
      setGuestCount("");
      setAddonQty({});
      setFnbPkgQty({});
      setManualFnbItems([]);
      setNotes("");
      setUseManualTotal(false);
      setManualTotalReason("");
      setManualFingerprint(null);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        <Input
          placeholder="Nama tamu"
          value={guestName}
          onChange={(e) => setGuestName(e.target.value)}
          required
        />
        <Input
          placeholder="No. HP (08...)"
          value={guestPhone}
          onChange={(e) => setGuestPhone(e.target.value)}
          required
        />
        <Input
          placeholder="Email (opsional)"
          type="email"
          value={guestEmail}
          onChange={(e) => setGuestEmail(e.target.value)}
        />
        <Input
          placeholder="Jumlah orang (opsional)"
          type="number"
          min={1}
          value={guestCount}
          onChange={(e) => setGuestCount(e.target.value)}
        />
      </div>

      {/* Pilihan ruangan (bisa gabungan yang valid) */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-kaktus-muted">
          Pilih Ruangan (bisa pilih gabungan R1+R2, R2+R3, atau R1+R2+R3; GKR
          berdiri sendiri)
        </p>
        <div className="flex flex-wrap gap-2">
          {rooms.map((room) => {
            const active = selectedRoomIds.includes(room.id);
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => toggleRoom(room.id)}
                className={`rounded-xl border px-3 py-2 text-xs transition-colors ${
                  active
                    ? "border-kaktus-green bg-kaktus-green-tint text-kaktus-green font-semibold"
                    : "border-kaktus-border bg-kaktus-surface-alt text-kaktus-text hover:bg-kaktus-surface-hover"
                }`}
              >
                {room.name} ({formatRupiah(room.hourlyRate)}/jam)
              </button>
            );
          })}
        </div>
        {!comboCheck.valid && comboCheck.error && (
          <p className="text-xs text-kaktus-danger">{comboCheck.error}</p>
        )}
      </div>

      {/* Jadwal */}
      <div className="grid gap-3 md:grid-cols-3">
        <Input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />
        <Input
          type="time"
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
          required
        />
        <Input
          type="time"
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
          required
        />
      </div>

      {/* Add-on & Paket F&B */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 rounded-xl border border-kaktus-border p-3">
          <p className="text-xs font-semibold text-kaktus-text">
            Add-on Fasilitas
          </p>
          {addons.map((addon) => (
            <div
              key={addon.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span>
                {addon.name} ({formatRupiah(addon.price)})
              </span>
              <input
                type="number"
                min={0}
                max={20}
                value={addonQty[addon.id] ?? 0}
                onChange={(e) =>
                  setAddonQty((prev) => ({
                    ...prev,
                    [addon.id]: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="h-8 w-16 rounded-lg border border-kaktus-border bg-kaktus-surface-alt px-2 text-center"
              />
            </div>
          ))}
        </div>

        <div className="space-y-2 rounded-xl border border-kaktus-border p-3">
          <p className="text-xs font-semibold text-kaktus-text">
            Paket F&B (per orang, harga otomatis DB)
          </p>
          {fnbPackages.map((pkg) => (
            <div
              key={pkg.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <div>
                <p className="font-medium">{pkg.name}</p>
                <p className="text-[11px] text-kaktus-muted">
                  {formatRupiah(pkg.pricePerPerson)} / orang
                </p>
              </div>
              <input
                type="number"
                min={0}
                max={200}
                value={fnbPkgQty[pkg.id] ?? 0}
                onChange={(e) =>
                  setFnbPkgQty((prev) => ({
                    ...prev,
                    [pkg.id]: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="h-8 w-16 rounded-lg border border-kaktus-border bg-kaktus-surface-alt px-2 text-center"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Item F&B Manual + Mode Service */}
      <div className="space-y-2 rounded-xl border border-kaktus-border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-kaktus-text">
            Item F&B Manual (di luar paket) & Service Charge
          </p>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={addManualFnbRow}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Tambah Item Manual
          </Button>
        </div>

        {manualFnbItems.map((item, idx) => (
          <div
            key={idx}
            className="grid gap-2 md:grid-cols-[2fr_1fr_80px_2fr_auto] items-center"
          >
            <MenuSuggestionInput
              placeholder="Nama item menu (ketik untuk saran)"
              value={item.itemName}
              menuItems={menuItems}
              onChange={(nextName) =>
                setManualFnbItems((prev) =>
                  prev.map((row, i) =>
                    i === idx ? { ...row, itemName: nextName } : row,
                  ),
                )
              }
              onSelectMenu={(chosen) =>
                setManualFnbItems((prev) =>
                  prev.map((row, i) =>
                    i === idx
                      ? {
                          ...row,
                          itemName: chosen.name,
                          unitPrice: chosen.price,
                        }
                      : row,
                  ),
                )
              }
            />
            <Input
              type="number"
              min={0}
              placeholder="Harga satuan"
              value={item.unitPrice}
              onChange={(e) =>
                setManualFnbItems((prev) =>
                  prev.map((row, i) =>
                    i === idx
                      ? { ...row, unitPrice: Number(e.target.value) || 0 }
                      : row,
                  ),
                )
              }
            />
            <Input
              type="number"
              min={1}
              placeholder="Qty"
              value={item.quantity}
              onChange={(e) =>
                setManualFnbItems((prev) =>
                  prev.map((row, i) =>
                    i === idx
                      ? {
                          ...row,
                          quantity: Math.max(1, Number(e.target.value) || 1),
                        }
                      : row,
                  ),
                )
              }
            />
            <Input
              placeholder="Catatan (opsional)"
              value={item.notes}
              onChange={(e) =>
                setManualFnbItems((prev) =>
                  prev.map((row, i) =>
                    i === idx ? { ...row, notes: e.target.value } : row,
                  ),
                )
              }
            />
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={() =>
                setManualFnbItems((prev) => prev.filter((_, i) => i !== idx))
              }
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <label className="text-xs text-kaktus-muted">Mode Service F&B:</label>
          <select
            value={fnbServiceMode}
            onChange={(e) =>
              setFnbServiceMode(e.target.value as FnbServiceModeValue)
            }
            className="h-9 rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-xs text-kaktus-text"
          >
            {(Object.keys(FNB_SERVICE_LABELS) as FnbServiceModeValue[]).map(
              (mode) => (
                <option key={mode} value={mode}>
                  {FNB_SERVICE_LABELS[mode]}
                </option>
              ),
            )}
          </select>
        </div>
      </div>

      {/* Metode Pembayaran Wajib & Ringkasan Total Otomatis */}
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs text-kaktus-muted">
            Metode Pembayaran (Wajib)
          </label>
          <select
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as SupportedPaymentMethod)
            }
            className="h-11 w-full rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-sm text-kaktus-text"
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-kaktus-muted">
            Waktu Bayar (WIB)
          </label>
          <Input
            type="datetime-local"
            value={paidAt}
            onChange={(e) => setPaidAt(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-kaktus-muted">
            Catatan
          </label>
          <Input
            placeholder="Catatan (opsional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 text-kaktus-muted">
            <p>
              Ruangan: {formatRupiah(totals.roomSubtotal)} · Add-on:{" "}
              {formatRupiah(totals.addonSubtotal)} · F&B:{" "}
              {formatRupiah(totals.fnbSubtotal)} · Service:{" "}
              {formatRupiah(totals.serviceCharge)} ={" "}
              <span className="font-semibold text-kaktus-text">
                {formatRupiah(totals.total)}
              </span>
            </p>
            <p className="text-sm font-semibold text-kaktus-text">
              Total Akhir ({useManualTotal ? "Manual" : "Otomatis"}):{" "}
              {formatRupiah(effectiveTotal)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!useManualTotal ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setManualTotalInput(String(totals.total));
                  setManualFingerprint(currentFingerprint);
                  setUseManualTotal(true);
                }}
              >
                Ganti Total Manual
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setUseManualTotal(false);
                  setManualFingerprint(null);
                }}
              >
                Kembali ke Hitungan Otomatis
              </Button>
            )}
            <Button type="submit" disabled={pending || !comboCheck.valid}>
              {pending ? "Menyimpan..." : "Buat Booking Offline (Lunas)"}
            </Button>
          </div>
        </div>

        {useManualTotal && (
          <div className="space-y-2 border-t border-kaktus-border pt-2.5">
            {manualItemsChanged && (
              <p className="rounded-sm border border-kaktus-amber/40 bg-kaktus-amber-dark/60 p-2 text-kaktus-amber">
                Item atau jadwal berubah setelah total manual diatur. Periksa
                kembali nominal manual atau klik &ldquo;Kembali ke Hitungan
                Otomatis&rdquo;.
              </p>
            )}
            <div className="grid gap-2 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-kaktus-muted">
                  Total Manual (Rp, min 0)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={manualTotalInput}
                  onChange={(e) => setManualTotalInput(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-kaktus-muted">
                  Alasan Total Manual (Wajib, min 3 huruf)
                </label>
                <Input
                  placeholder="Contoh: Kesepakatan diskon khusus..."
                  value={manualTotalReason}
                  onChange={(e) => setManualTotalReason(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {message && (
        <p
          className={`text-xs ${
            message.type === "ok" ? "text-kaktus-green" : "text-kaktus-danger"
          }`}
        >
          {message.text}
        </p>
      )}
    </form>
  );
}
