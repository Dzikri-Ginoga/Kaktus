"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookingStatus } from "@prisma/client";
import {
  ArrowLeft,
  Clock,
  MessageCircle,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PriceBreakdown } from "@/components/shared/PriceBreakdown";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import {
  MenuSuggestionInput,
  type MenuSuggestionOption,
} from "@/features/admin/components/MenuSuggestionInput";
import {
  extendBookingHoldAction,
  recordBookingPaymentAction,
  refundConfirmedBookingAction,
  reverseBookingPaymentAction,
  updateAdminBookingDetailAction,
} from "@/features/admin/actions/reservation-actions";
import { updateBookingStatusAction } from "@/features/admin/actions/admin-actions";
import {
  calculateBookingTotals,
  FNB_SERVICE_LABELS,
  shouldPreserveStoredRoomSubtotal,
  type FnbServiceModeValue,
} from "@/lib/booking-pricing";
import {
  canModifyOrRefundConfirmedBooking,
  getPaymentBalanceStatus,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type SupportedPaymentMethod,
} from "@/lib/booking-policy";
import { formatRupiah } from "@/lib/money";
import { validateRoomCombination } from "@/lib/room-rules";
import {
  BUSINESS_TIMEZONE,
  formatBookingSlotRange,
  formatJakartaDate,
  formatJakartaTime,
} from "@/lib/time";
import { createAdminToCustomerWhatsAppLink } from "@/lib/whatsapp";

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
  menuNotes: string | null;
}

interface BookingDetailData {
  id: string;
  code: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string | null;
  guestCount: number | null;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  holdExpiresAt: string | null;
  roomSubtotal: number;
  addonSubtotal: number;
  fnbSubtotal: number;
  serviceCharge: number;
  fnbServiceMode: FnbServiceModeValue;
  discount: number;
  total: number;
  manualTotal?: number | null;
  manualTotalReason?: string | null;
  paidTotal: number;
  refundedAt: string | null;
  refundAmount: number | null;
  refundReason: string | null;
  notes: string | null;
  createdAt: string;
  rooms: Array<{
    roomId: string;
    room: { id: string; slug: string; name: string; hourlyRate: number };
  }>;
  addons: Array<{
    addonId: string;
    quantity: number;
    unitPrice: number;
    addon: { id: string; name: string };
  }>;
  fnbItems: Array<{
    id: string;
    fnbPackageId: string | null;
    itemName: string;
    unitPrice: number;
    quantity: number;
    notes: string | null;
  }>;
  payments: Array<{
    id: string;
    invoiceNumber: string;
    amount: number;
    method: string;
    status: string;
    isReversal?: boolean;
    reversedPaymentId?: string | null;
    note?: string | null;
    paidAt: string | null;
  }>;
  events: Array<{
    id: string;
    type: string;
    note: string | null;
    actorId: string | null;
    createdAt: string;
  }>;
}

interface ManualFnbDraft {
  itemName: string;
  unitPrice: number;
  quantity: number;
  notes: string;
}

function toJakartaDateInput(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function toJakartaTimeInput(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: BUSINESS_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

function defaultPaidAtLocal(): string {
  const now = new Date();
  const jakartaOffsetMs = 7 * 60 * 60 * 1000;
  return new Date(now.getTime() + jakartaOffsetMs).toISOString().slice(0, 16);
}

export function AdminBookingDetailClient({
  booking,
  rooms,
  addons,
  fnbPackages,
  menuItems,
}: {
  booking: BookingDetailData;
  rooms: RoomOption[];
  addons: AddonOption[];
  fnbPackages: FnbPackageOption[];
  menuItems: MenuSuggestionOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Edit form state
  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>(() =>
    booking.rooms.map((r) => r.roomId),
  );
  const [date, setDate] = useState(() => toJakartaDateInput(booking.startsAt));
  const [startTime, setStartTime] = useState(() =>
    toJakartaTimeInput(booking.startsAt),
  );
  const [endTime, setEndTime] = useState(() =>
    toJakartaTimeInput(booking.endsAt),
  );
  const [guestCount, setGuestCount] = useState<string>(
    booking.guestCount ? String(booking.guestCount) : "",
  );
  const [addonQty, setAddonQty] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const a of booking.addons) {
      map[a.addonId] = a.quantity;
    }
    return map;
  });
  const [fnbPkgQty, setFnbPkgQty] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const item of booking.fnbItems) {
      if (item.fnbPackageId) {
        map[item.fnbPackageId] = (map[item.fnbPackageId] ?? 0) + item.quantity;
      }
    }
    return map;
  });
  const [manualFnbItems, setManualFnbItems] = useState<ManualFnbDraft[]>(() =>
    booking.fnbItems
      .filter((item) => !item.fnbPackageId)
      .map((item) => ({
        itemName: item.itemName,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        notes: item.notes ?? "",
      })),
  );
  const [fnbServiceMode, setFnbServiceMode] = useState<FnbServiceModeValue>(
    booking.fnbServiceMode,
  );
  const [notes, setNotes] = useState<string>(booking.notes ?? "");

  // Manual total override state
  const [useManualTotal, setUseManualTotal] = useState<boolean>(
    booking.manualTotal !== null && booking.manualTotal !== undefined,
  );
  const [manualTotalInput, setManualTotalInput] = useState<string>(() =>
    String(booking.manualTotal ?? booking.total),
  );
  const [manualTotalReason, setManualTotalReason] = useState<string>(
    booking.manualTotalReason ?? "",
  );
  const [manualFingerprint, setManualFingerprint] = useState<string | null>(
    () =>
      booking.manualTotal !== null && booking.manualTotal !== undefined
        ? JSON.stringify({
            roomIds: [...booking.rooms.map((r) => r.roomId)].sort(),
            date: toJakartaDateInput(booking.startsAt),
            startTime: toJakartaTimeInput(booking.startsAt),
            endTime: toJakartaTimeInput(booking.endsAt),
            addons: booking.addons.map((a) => [a.addonId, a.quantity]),
            fnbItems: booking.fnbItems.map((f) => [
              f.fnbPackageId,
              f.itemName,
              f.unitPrice,
              f.quantity,
            ]),
            fnbServiceMode: booking.fnbServiceMode,
          })
        : null,
  );

  // Payment form state
  const balance = getPaymentBalanceStatus(booking.total, booking.paidTotal);
  const [payMethod, setPayMethod] =
    useState<SupportedPaymentMethod>("TRANSFER");
  const [payAmount, setPayAmount] = useState<string>(() =>
    String(
      balance.underpaidAmount > 0 ? balance.underpaidAmount : booking.total,
    ),
  );
  const [paidAt, setPaidAt] = useState<string>(defaultPaidAtLocal);

  // Extend HOLD state
  const [extraMinutes, setExtraMinutes] = useState<number>(30);

  // Refund state
  const [refundReason, setRefundReason] = useState<string>("");
  const [confirmRefundOpen, setConfirmRefundOpen] = useState(false);

  // Payment reversal state
  const [revTargetId, setRevTargetId] = useState<string>("");
  const [revAmount, setRevAmount] = useState<string>("");
  const [revReason, setRevReason] = useState<string>("");
  const [confirmReverseOpen, setConfirmReverseOpen] = useState(false);

  const isHold = booking.status === BookingStatus.HOLD;
  const isConfirmed = booking.status === BookingStatus.CONFIRMED;
  const isTerminal =
    booking.status === BookingStatus.EXPIRED ||
    booking.status === BookingStatus.CANCELLED ||
    booking.status === BookingStatus.COMPLETED;
  const hasPaid =
    booking.paidTotal > 0 || booking.payments.some((p) => p.status === "PAID");

  const hMinusOneCheck = useMemo(
    () => canModifyOrRefundConfirmedBooking(new Date(booking.startsAt)),
    [booking.startsAt],
  );

  const canEdit = !isTerminal && (!isConfirmed || hMinusOneCheck.allowed);
  const canRefund =
    (isConfirmed && hMinusOneCheck.allowed) || (isHold && hasPaid);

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
    if (!startTime || !endTime) return 0;
    const [sh, sm] = startTime.split(":").map(Number);
    const [eh, em] = endTime.split(":").map(Number);
    const diff = (eh * 60 + em - (sh * 60 + sm)) / 60;
    return diff > 0 ? diff : 0;
  }, [startTime, endTime]);

  const previewTotals = useMemo(() => {
    const startCandidate = new Date(`${date}T${startTime}:00+07:00`);
    const endCandidate = new Date(`${date}T${endTime}:00+07:00`);
    const preserveRoom =
      Number.isFinite(startCandidate.getTime()) &&
      Number.isFinite(endCandidate.getTime()) &&
      shouldPreserveStoredRoomSubtotal({
        oldRoomIds: booking.rooms.map((r) => r.roomId),
        newRoomIds: selectedRoomIds,
        oldStartsAt: new Date(booking.startsAt),
        newStartsAt: startCandidate,
        oldEndsAt: new Date(booking.endsAt),
        newEndsAt: endCandidate,
      });

    const roomSubtotal = preserveRoom
      ? booking.roomSubtotal
      : Math.round(
          selectedRooms.reduce((sum, r) => sum + r.hourlyRate, 0) *
            durationHours,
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
      discount: booking.discount,
    });
  }, [
    booking.rooms,
    booking.startsAt,
    booking.endsAt,
    booking.roomSubtotal,
    booking.discount,
    date,
    startTime,
    endTime,
    selectedRoomIds,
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
        startTime,
        endTime,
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
      startTime,
      endTime,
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
  const effectivePreviewTotal = useManualTotal
    ? Math.max(0, Math.round(Number(manualTotalInput) || 0))
    : previewTotals.total;

  const primaryPayment = booking.payments[0];
  const waCustomerLink = createAdminToCustomerWhatsAppLink({
    bookingCode: booking.code,
    invoiceNumber: primaryPayment?.invoiceNumber,
    guestName: booking.guestName,
    guestPhone: booking.guestPhone,
    roomNames: booking.rooms.map((r) => r.room.name),
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    addons: booking.addons.map((a) => ({
      name: a.addon.name,
      quantity: a.quantity,
    })),
    fnbItems: booking.fnbItems.map((item) => ({
      name: item.itemName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
    serviceCharge: booking.serviceCharge,
    discount: booking.discount,
    totalAmount: booking.total,
    paidTotal: booking.paidTotal,
  });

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

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateAdminBookingDetailAction({
        bookingId: booking.id,
        roomIds: selectedRoomIds,
        date,
        startTime,
        endTime,
        guestCount: guestCount ? Number(guestCount) : null,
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
        notes,
      });
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({
        type: "ok",
        text: "Perubahan reservasi disimpan dan total dihitung ulang.",
      });
      router.refresh();
    });
  };

  const handleExtendHold = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await extendBookingHoldAction({
        bookingId: booking.id,
        extraMinutes,
      });
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({
        type: "ok",
        text: `HOLD diperpanjang +${extraMinutes} menit.`,
      });
      router.refresh();
    });
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await recordBookingPaymentAction({
        bookingId: booking.id,
        method: payMethod,
        amount: Number(payAmount),
        paidAt: `${paidAt}:00+07:00`,
      });
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({
        type: "ok",
        text: "Pembayaran berhasil dicatat.",
      });
      router.refresh();
    });
  };

  const handleConfirmBooking = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateBookingStatusAction({
        bookingId: booking.id,
        status: "CONFIRMED",
      });
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({
        type: "ok",
        text: "Reservasi berhasil dikonfirmasi (CONFIRMED).",
      });
      router.refresh();
    });
  };

  const executeRefund = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await refundConfirmedBookingAction({
        bookingId: booking.id,
        reason: refundReason,
      });
      setConfirmRefundOpen(false);
      if (!res.success) {
        setFeedback({ type: "err", text: res.error });
        return;
      }
      setFeedback({
        type: "ok",
        text: "Refund dicatat, slot dilepas, dan poin member ditarik kembali.",
      });
      router.refresh();
    });
  };

  const handleRefund = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmRefundOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/admin/reservasi"
            className="inline-flex items-center gap-1.5 text-xs text-kaktus-muted hover:text-kaktus-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Daftar Reservasi
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-3xl font-semibold">
              {booking.code}
            </h1>
            <StatusBadge status={booking.status} />
            {primaryPayment?.invoiceNumber && (
              <span className="rounded-lg border border-kaktus-border px-2.5 py-1 text-xs font-mono text-kaktus-muted">
                {primaryPayment.invoiceNumber}
              </span>
            )}
          </div>
          <p className="text-xs text-kaktus-muted">
            Dipesan pada {formatJakartaDate(booking.createdAt)}{" "}
            {formatJakartaTime(booking.createdAt)} · Jadwal:{" "}
            {formatBookingSlotRange(booking.startsAt, booking.endsAt)}
          </p>
        </div>

        <a
          href={waCustomerLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-kaktus-green-solid px-4 text-xs font-semibold text-kaktus-green-ink transition-colors hover:bg-kaktus-green-hover"
        >
          <MessageCircle className="h-4 w-4" />
          Kirim Rincian Terbaru via WhatsApp
        </a>
      </div>

      {isHold && hasPaid && (
        <div className="rounded-xl border border-kaktus-amber/40 bg-kaktus-amber-dark/60 p-3 text-xs text-kaktus-amber">
          Booking HOLD ini sudah memiliki pembayaran tercatat. HOLD tidak akan
          kedaluwarsa otomatis — silakan segera{" "}
          <span className="font-semibold">Konfirmasi</span> (jika sudah lunas)
          atau proses <span className="font-semibold">Refund</span> di bawah.
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border p-3 text-xs ${
            feedback.type === "ok"
              ? "border-kaktus-green/40 bg-kaktus-green-tint text-kaktus-green"
              : "border-kaktus-danger/40 bg-kaktus-danger-dark text-kaktus-danger"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Ringkasan Customer & Pembayaran */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Data Pemesan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            <p>
              <span className="text-kaktus-muted">Nama:</span>{" "}
              <span className="font-medium">{booking.guestName}</span>
            </p>
            <p>
              <span className="text-kaktus-muted">No. HP:</span>{" "}
              <span>{booking.guestPhone}</span>
            </p>
            <p>
              <span className="text-kaktus-muted">Email:</span>{" "}
              <span>{booking.guestEmail ?? "-"}</span>
            </p>
            <p>
              <span className="text-kaktus-muted">Jumlah Orang:</span>{" "}
              <span>{booking.guestCount ?? "-"}</span>
            </p>
            <p>
              <span className="text-kaktus-muted">Catatan:</span>{" "}
              <span>{booking.notes ?? "-"}</span>
            </p>
            {booking.refundedAt && (
              <div className="mt-2 rounded-lg border border-kaktus-danger/30 bg-kaktus-danger-dark p-2.5 text-xs text-kaktus-danger">
                Refund dicatat:{" "}
                {formatRupiah(booking.refundAmount ?? booking.paidTotal)} (
                {booking.refundReason})
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Ringkasan Tagihan & Pembayaran</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <PriceBreakdown
              roomSubtotal={booking.roomSubtotal}
              addonSubtotal={booking.addonSubtotal}
              fnbSubtotal={booking.fnbSubtotal}
              serviceCharge={booking.serviceCharge}
              discount={booking.discount}
              total={booking.total}
            />
            <div className="border-t border-kaktus-border pt-2 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-kaktus-muted">Sudah Dibayar:</span>
                <span className="font-semibold">
                  {formatRupiah(booking.paidTotal)}
                </span>
              </div>
              {balance.status === "UNDERPAID" && (
                <div className="flex justify-between text-kaktus-danger font-semibold">
                  <span>Kurang Bayar (wajib dilunasi):</span>
                  <span>{formatRupiah(balance.underpaidAmount)}</span>
                </div>
              )}
              {balance.status === "OVERPAID" && (
                <div className="flex justify-between text-kaktus-amber font-semibold">
                  <span>Kelebihan Bayar (dicatat):</span>
                  <span>{formatRupiah(balance.overpaidAmount)}</span>
                </div>
              )}
              {balance.status === "SETTLED" && booking.paidTotal > 0 && (
                <div className="text-kaktus-green font-semibold">
                  Status Pembayaran: Lunas
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Perpanjang HOLD */}
      {isHold && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-kaktus-green" />
              Perpanjang Waktu HOLD
            </CardTitle>
            <p className="text-xs text-kaktus-muted">
              Batas HOLD saat ini:{" "}
              {booking.holdExpiresAt
                ? `${formatJakartaDate(booking.holdExpiresAt)} ${formatJakartaTime(booking.holdExpiresAt)}`
                : "-"}
            </p>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            {[15, 30, 45, 60].map((m) => (
              <Button
                key={m}
                type="button"
                size="sm"
                variant={extraMinutes === m ? "primary" : "secondary"}
                onClick={() => setExtraMinutes(m)}
              >
                +{m} menit
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              disabled={pending}
              onClick={handleExtendHold}
            >
              Terapkan Perpanjangan
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Catat Pembayaran & Konfirmasi */}
      {!isTerminal && (
        <Card>
          <CardHeader>
            <CardTitle>Pembayaran & Konfirmasi (Lunas = Tanpa DP)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleRecordPayment}
              className="grid gap-3 md:grid-cols-4 items-end"
            >
              <div>
                <label className="mb-1 block text-xs text-kaktus-muted">
                  Metode Bayar
                </label>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as SupportedPaymentMethod)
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
                  Nominal Bayar (Rp)
                </label>
                <Input
                  type="number"
                  min={1}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  required
                />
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
              <Button type="submit" disabled={pending}>
                Catat Pembayaran
              </Button>
            </form>

            {isHold && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-kaktus-border pt-3">
                <p className="text-xs text-kaktus-muted">
                  {balance.isFullyPaid
                    ? "Pembayaran sudah lunas. Reservasi siap dikonfirmasi."
                    : "Tombol Konfirmasi hanya aktif setelah pembayaran tercatat lunas (100%)."}
                </p>
                <Button
                  type="button"
                  disabled={pending || !balance.isFullyPaid}
                  onClick={handleConfirmBooking}
                >
                  Konfirmasi (HOLD → CONFIRMED)
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!isTerminal && (
        <Card>
          <CardHeader>
            <CardTitle>Riwayat Pembayaran & Entri Pembalik</CardTitle>
            <p className="text-xs text-kaktus-muted">
              Pembayaran yang sudah tercatat tidak dihapus; koreksi dilakukan
              dengan membuat entri pembalik bernilai negatif.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 text-xs">
              {booking.payments.map((p) => {
                const reversedSum = booking.payments
                  .filter((r) => r.isReversal && r.reversedPaymentId === p.id)
                  .reduce((s, r) => s + Math.abs(r.amount), 0);
                const remaining = Math.max(0, p.amount - reversedSum);
                const canReverseThis =
                  !p.isReversal &&
                  p.amount > 0 &&
                  p.status !== "REFUNDED" &&
                  remaining > 0 &&
                  booking.paidTotal > 0;
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-kaktus-border p-2.5"
                  >
                    <div>
                      <p className="font-mono font-semibold">
                        {p.invoiceNumber}{" "}
                        {p.isReversal && (
                          <span className="ml-1 rounded bg-kaktus-danger-dark px-1.5 py-0.5 text-[10px] text-kaktus-danger">
                            PEMBALIK
                          </span>
                        )}
                      </p>
                      <p className="text-kaktus-muted">
                        {p.method} · {p.status}
                        {p.note ? ` · ${p.note}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-semibold ${
                          p.amount < 0
                            ? "text-kaktus-danger"
                            : "text-kaktus-text"
                        }`}
                      >
                        {p.amount < 0
                          ? `-${formatRupiah(Math.abs(p.amount))}`
                          : formatRupiah(p.amount)}
                      </span>
                      {canReverseThis && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setRevTargetId(p.id);
                            setRevAmount(
                              String(Math.min(remaining, booking.paidTotal)),
                            );
                            setRevReason("");
                          }}
                        >
                          Buat Pembalik
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {revTargetId && (
              <div className="rounded-xl border border-kaktus-amber/40 bg-kaktus-amber-dark/40 p-3 space-y-2.5">
                <p className="text-xs font-semibold text-kaktus-amber">
                  Buat Entri Pembalik Pembayaran
                </p>
                <div className="grid gap-2 md:grid-cols-3">
                  <Input
                    type="number"
                    min={1}
                    placeholder="Nominal pembalik (Rp)"
                    value={revAmount}
                    onChange={(e) => setRevAmount(e.target.value)}
                  />
                  <Input
                    placeholder="Alasan koreksi (min 3 karakter)"
                    value={revReason}
                    onChange={(e) => setRevReason(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      disabled={
                        pending ||
                        Number(revAmount) <= 0 ||
                        revReason.trim().length < 3
                      }
                      onClick={() => setConfirmReverseOpen(true)}
                    >
                      Simpan Pembalik
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setRevTargetId("")}
                    >
                      Batal
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmReverseOpen}
        title="Buat Entri Pembalik Pembayaran?"
        description={`Akan dibuat entri pembalik sebesar -${formatRupiah(Number(revAmount) || 0)} dengan alasan "${revReason}". Total terbayar akan berkurang dan jika reservasi CONFIRMED menjadi kurang bayar, status tetap CONFIRMED dengan penanda Kurang Bayar.`}
        confirmLabel="Ya, Buat Entri Pembalik"
        variant="danger"
        loading={pending}
        onCancel={() => setConfirmReverseOpen(false)}
        onConfirm={() => {
          setFeedback(null);
          startTransition(async () => {
            const res = await reverseBookingPaymentAction({
              bookingId: booking.id,
              paymentId: revTargetId,
              amount: Number(revAmount),
              reason: revReason,
            });
            setConfirmReverseOpen(false);
            if (!res.success) {
              setFeedback({ type: "err", text: res.error });
              return;
            }
            setRevTargetId("");
            setRevReason("");
            setFeedback({
              type: "ok",
              text: `Entri pembalik ${res.revInvoice} berhasil dicatat.`,
            });
            router.refresh();
          });
        }}
      />

      {/* Edit Detail Reservasi */}
      <Card>
        <CardHeader>
          <CardTitle>Edit Detail Reservasi</CardTitle>
          {isConfirmed && !hMinusOneCheck.allowed && (
            <p className="text-xs text-kaktus-danger">
              {hMinusOneCheck.reason}
            </p>
          )}
          {isConfirmed && hMinusOneCheck.allowed && (
            <p className="text-xs text-kaktus-muted">
              Batas edit/refund H-1: sampai{" "}
              {formatJakartaDate(hMinusOneCheck.deadline)}{" "}
              {formatJakartaTime(hMinusOneCheck.deadline)}.
            </p>
          )}
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <fieldset disabled={!canEdit || pending} className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-medium text-kaktus-muted">
                  Ruangan (validasi kombinasi & bentrok otomatis)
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
                  <p className="text-xs text-kaktus-danger">
                    {comboCheck.error}
                  </p>
                )}
              </div>

              <div className="grid gap-3 md:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs text-kaktus-muted">
                    Tanggal
                  </label>
                  <Input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-kaktus-muted">
                    Jam Mulai
                  </label>
                  <Input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-kaktus-muted">
                    Jam Selesai
                  </label>
                  <Input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-kaktus-muted">
                    Jumlah Orang
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={guestCount}
                    onChange={(e) => setGuestCount(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 rounded-xl border border-kaktus-border p-3">
                  <p className="text-xs font-semibold">Add-on Fasilitas</p>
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
                            [addon.id]: Math.max(
                              0,
                              Number(e.target.value) || 0,
                            ),
                          }))
                        }
                        className="h-8 w-16 rounded-lg border border-kaktus-border bg-kaktus-surface-alt px-2 text-center"
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2 rounded-xl border border-kaktus-border p-3">
                  <p className="text-xs font-semibold">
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

              {/* Item F&B Manual */}
              <div className="space-y-2 rounded-xl border border-kaktus-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold">
                    Item F&B Manual (menu di luar paket) & Mode Service
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setManualFnbItems((prev) => [
                        ...prev,
                        { itemName: "", unitPrice: 0, quantity: 1, notes: "" },
                      ])
                    }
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
                      placeholder="Harga"
                      value={item.unitPrice}
                      onChange={(e) =>
                        setManualFnbItems((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  unitPrice: Math.max(
                                    0,
                                    Number(e.target.value) || 0,
                                  ),
                                }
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
                                  quantity: Math.max(
                                    1,
                                    Number(e.target.value) || 1,
                                  ),
                                }
                              : row,
                          ),
                        )
                      }
                    />
                    <Input
                      placeholder="Catatan item"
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
                        setManualFnbItems((prev) =>
                          prev.filter((_, i) => i !== idx),
                        )
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <label className="text-xs text-kaktus-muted">
                    Mode Service F&B:
                  </label>
                  <select
                    value={fnbServiceMode}
                    onChange={(e) =>
                      setFnbServiceMode(e.target.value as FnbServiceModeValue)
                    }
                    className="h-9 rounded-xl border border-kaktus-border bg-kaktus-surface-alt px-3 text-xs text-kaktus-text"
                  >
                    {(
                      Object.keys(FNB_SERVICE_LABELS) as FnbServiceModeValue[]
                    ).map((mode) => (
                      <option key={mode} value={mode}>
                        {FNB_SERVICE_LABELS[mode]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-kaktus-muted">
                  Catatan Reservasi
                </label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Catatan tambahan..."
                />
              </div>

              <div className="space-y-3 rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-kaktus-muted">
                      Preview Hitungan Otomatis: Ruangan{" "}
                      {formatRupiah(previewTotals.roomSubtotal)} + Add-on{" "}
                      {formatRupiah(previewTotals.addonSubtotal)} + F&B{" "}
                      {formatRupiah(previewTotals.fnbSubtotal)} + Service{" "}
                      {formatRupiah(previewTotals.serviceCharge)} - Voucher{" "}
                      {formatRupiah(previewTotals.discount)} ={" "}
                      <span className="font-semibold text-kaktus-text">
                        {formatRupiah(previewTotals.total)}
                      </span>
                    </p>
                    <p className="mt-1 text-sm font-semibold text-kaktus-text">
                      Total Akhir ({useManualTotal ? "Manual" : "Otomatis"}):{" "}
                      {formatRupiah(effectivePreviewTotal)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!useManualTotal ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setManualTotalInput(String(previewTotals.total));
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
                    <Button
                      type="submit"
                      disabled={!canEdit || pending || !comboCheck.valid}
                    >
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                      Simpan Perubahan & Hitung Ulang
                    </Button>
                  </div>
                </div>

                {useManualTotal && (
                  <div className="space-y-2 border-t border-kaktus-border pt-2.5">
                    {manualItemsChanged && (
                      <p className="rounded-sm border border-kaktus-amber/40 bg-kaktus-amber-dark/60 p-2 text-kaktus-amber">
                        Item atau jadwal berubah setelah total manual diatur.
                        Periksa kembali nominal manual atau klik &ldquo;Kembali
                        ke Hitungan Otomatis&rdquo;.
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
                          placeholder="Contoh: Kesepakatan diskon khusus admin..."
                          value={manualTotalReason}
                          onChange={(e) => setManualTotalReason(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </fieldset>
          </form>
        </CardContent>
      </Card>

      {/* Pembatalan & Refund */}
      {(isConfirmed || (isHold && hasPaid)) && (
        <Card>
          <CardHeader>
            <CardTitle>
              {isConfirmed
                ? "Pembatalan & Refund Penuh (Batas H-1)"
                : "Pembatalan & Refund Pembayaran (HOLD)"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {canRefund ? (
              <form onSubmit={handleRefund} className="flex flex-wrap gap-3">
                <Input
                  className="flex-1 min-w-[240px]"
                  placeholder="Alasan pembatalan / refund..."
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  required
                />
                <Button type="submit" variant="danger" disabled={pending}>
                  Batalkan & Catat Refund Penuh
                </Button>
              </form>
            ) : (
              <p className="text-xs text-kaktus-danger">
                {hMinusOneCheck.reason}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmRefundOpen}
        title="Konfirmasi Pembatalan & Refund?"
        description={`Reservasi ${booking.code} akan dibatalkan, slot ruangan dilepas, poin member (jika ada) ditarik kembali, dan refund penuh sebesar ${formatRupiah(booking.paidTotal > 0 ? booking.paidTotal : booking.total)} akan dicatat.`}
        confirmLabel="Ya, Catat Refund"
        variant="danger"
        loading={pending}
        onCancel={() => setConfirmRefundOpen(false)}
        onConfirm={executeRefund}
      />

      {/* Riwayat Perubahan */}
      <Card>
        <CardHeader>
          <CardTitle>Riwayat Perubahan & Aktivitas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {booking.events.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-wrap items-start justify-between gap-2 border-b border-kaktus-border pb-2 text-xs last:border-0"
            >
              <div>
                <span className="font-mono font-semibold text-kaktus-green">
                  {ev.type}
                </span>
                <p className="text-kaktus-text">{ev.note ?? "-"}</p>
                {ev.actorId && (
                  <p className="text-[11px] text-kaktus-muted">
                    Oleh: {ev.actorId}
                  </p>
                )}
              </div>
              <span className="text-kaktus-muted">
                {formatJakartaDate(ev.createdAt)}{" "}
                {formatJakartaTime(ev.createdAt)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
