"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  ImageOff,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { BookingCalendar } from "@/features/booking/components/BookingCalendar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { BackButton } from "@/components/shared/BackButton";
import { PriceBreakdown } from "@/components/shared/PriceBreakdown";
import { RoomImageGallery } from "@/components/shared/RoomImageGallery";
import {
  getRoomCombinationLabel,
  validateRoomCombination,
} from "@/lib/room-rules";
import {
  getAvailableStartHours,
  RESERVATION_CLOSE_HOUR,
} from "@/lib/booking-hours";
import { formatRupiah } from "@/lib/money";
import {
  createBookingAction,
  previewBookingVoucherAction,
} from "@/features/booking/actions/create-booking";
import type { BookedSlotItem } from "@/features/booking/queries/booking-queries";
import { cn } from "@/lib/utils";

export interface RoomItem {
  id: string;
  slug: string;
  name: string;
  areaFloor: string;
  capacity: number;
  hourlyRate: number;
  description: string | null;
  imageUrl: string | null;
  images: string[];
}

export interface RoomConfigurationOption {
  id: string;
  name: string;
  totalCapacity: number;
  description: string | null;
  imageUrl: string | null;
  images: string[];
  roomIds: string[];
}

export interface AddonItem {
  id: string;
  name: string;
  price: number;
  description: string | null;
}

interface BookingWizardProps {
  rooms: RoomItem[];
  addons: AddonItem[];
  roomConfigurations?: RoomConfigurationOption[];
  initialDate: string;
  initialBookedSlots: BookedSlotItem[];
  initialMonthBookedDates?: Record<string, number>;
  holdDurationMinutes?: number;
  currentUser?: {
    name?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
}

const DURATIONS = [1, 2, 3, 4];

function formatLongDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00+07:00`);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

function formatHourRange(startHour: number, durationHours: number): string {
  const start = `${String(startHour).padStart(2, "0")}.00`;
  const end = `${String(startHour + durationHours).padStart(2, "0")}.00`;
  return `${start}–${end}`;
}

function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  const setA = new Set(a);
  return b.every((id) => setA.has(id));
}

export function BookingWizard({
  rooms,
  addons,
  roomConfigurations = [],
  initialDate,
  initialBookedSlots,
  initialMonthBookedDates = {},
  holdDurationMinutes = 45,
  currentUser,
}: BookingWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1 state
  const initialMonth = initialDate.slice(0, 7);
  const [visibleMonth, setVisibleMonth] = useState(initialMonth);
  const [monthBookedCache, setMonthBookedCache] = useState<
    Record<string, Record<string, number>>
  >(() => ({ [initialMonth]: initialMonthBookedDates }));
  const [isLoadingMonth, setIsLoadingMonth] = useState(false);
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [durationHours, setDurationHours] = useState(2);
  const [startHour, setStartHour] = useState(14);
  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>(() =>
    rooms.length > 0 ? [rooms[0].id] : [],
  );
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [bookedSlots, setBookedSlots] =
    useState<BookedSlotItem[]>(initialBookedSlots);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [slotFetchError, setSlotFetchError] = useState<string | null>(null);
  const [slotRefreshNonce, setSlotRefreshNonce] = useState(0);
  const hasUserChangedDateRef = useRef(false);

  const availableStartHours = useMemo(
    () => getAvailableStartHours(durationHours),
    [durationHours],
  );

  // Step 2 state
  const [guestName, setGuestName] = useState(currentUser?.name ?? "");
  const [guestPhone, setGuestPhone] = useState(currentUser?.phone ?? "");
  const [guestEmail, setGuestEmail] = useState(currentUser?.email ?? "");
  const [guestCount, setGuestCount] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [voucherInput, setVoucherInput] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<{
    id: string;
    code: string;
    tierName: string;
    value: number;
  } | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [isCheckingVoucher, setIsCheckingVoucher] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Fetch ringkasan tanggal terbooking saat berpindah bulan di kalender
  useEffect(() => {
    if (monthBookedCache[visibleMonth] !== undefined) return;

    let cancelled = false;
    setIsLoadingMonth(true);
    fetch(
      `/api/bookings/availability?month=${encodeURIComponent(visibleMonth)}`,
    )
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data && typeof data.bookedDates === "object") {
          setMonthBookedCache((prev) => ({
            ...prev,
            [visibleMonth]: data.bookedDates,
          }));
        }
      })
      .catch(() => {
        // Fallback diam-diam jika gagal fetch
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMonth(false);
      });

    return () => {
      cancelled = true;
    };
  }, [visibleMonth, monthBookedCache]);

  // Fetch booked slots when date changes or user retries (StrictMode-safe)
  useEffect(() => {
    if (!hasUserChangedDateRef.current && slotRefreshNonce === 0) {
      return;
    }

    let cancelled = false;
    setBookedSlots([]);
    setIsLoadingSlots(true);
    setSlotFetchError(null);
    fetch(`/api/bookings/availability?date=${encodeURIComponent(selectedDate)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Gagal memuat jadwal");
        return res.json();
      })
      .then((data) => {
        if (!cancelled) {
          if (Array.isArray(data.slots)) {
            setBookedSlots(data.slots);
          } else {
            setBookedSlots([]);
            setSlotFetchError(
              "Data ketersediaan ruangan tidak valid. Silakan muat ulang.",
            );
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBookedSlots([]);
          setSlotFetchError(
            "Gagal memuat ketersediaan ruangan. Periksa koneksi Anda lalu coba lagi.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDate, slotRefreshNonce]);

  const slotStartMs = useMemo(() => {
    const h = String(startHour).padStart(2, "0");
    return new Date(`${selectedDate}T${h}:00:00+07:00`).getTime();
  }, [selectedDate, startHour]);

  const slotEndMs = useMemo(
    () => slotStartMs + durationHours * 60 * 60 * 1000,
    [slotStartMs, durationHours],
  );

  // Cek apakah ruangan bentrok di slot terpilih
  const roomConflictMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const slot of bookedSlots) {
      const bStart = new Date(slot.startsAt).getTime();
      const bEnd = new Date(slot.endsAt).getTime();
      if (bStart < slotEndMs && bEnd > slotStartMs) {
        const sTime = new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date(slot.startsAt));
        const eTime = new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date(slot.endsAt));
        map.set(slot.roomId, `${sTime}–${eTime}`);
      }
    }
    return map;
  }, [bookedSlots, slotStartMs, slotEndMs]);

  // Cek slot jam mana saja yang bentrok dengan ruangan terpilih
  const conflictingStartHours = useMemo(() => {
    const busy = new Set<number>();
    if (selectedRoomIds.length === 0 || bookedSlots.length === 0) return busy;
    const selectedSet = new Set(selectedRoomIds);

    for (const hour of availableStartHours) {
      const h = String(hour).padStart(2, "0");
      const hStart = new Date(`${selectedDate}T${h}:00:00+07:00`).getTime();
      const hEnd = hStart + durationHours * 60 * 60 * 1000;
      for (const slot of bookedSlots) {
        if (!selectedSet.has(slot.roomId)) continue;
        const bStart = new Date(slot.startsAt).getTime();
        const bEnd = new Date(slot.endsAt).getTime();
        if (bStart < hEnd && bEnd > hStart) {
          busy.add(hour);
          break;
        }
      }
    }
    return busy;
  }, [
    bookedSlots,
    selectedRoomIds,
    selectedDate,
    durationHours,
    availableStartHours,
  ]);

  // Otomatis hapus pilihan ruangan jika ternyata bentrok saat ganti jam/tanggal
  useEffect(() => {
    setSelectedRoomIds((prev) => prev.filter((id) => !roomConflictMap.has(id)));
  }, [roomConflictMap]);

  const selectedRooms = useMemo(
    () => rooms.filter((r) => selectedRoomIds.includes(r.id)),
    [rooms, selectedRoomIds],
  );

  const roomCombinationCheck = useMemo(() => {
    if (selectedRooms.length === 0) {
      return { valid: true as const };
    }
    return validateRoomCombination(selectedRooms.map((r) => r.slug));
  }, [selectedRooms]);

  const selectedAddons = useMemo(
    () => addons.filter((a) => selectedAddonIds.includes(a.id)),
    [addons, selectedAddonIds],
  );

  const totalCapacity = useMemo(
    () => selectedRooms.reduce((sum, r) => sum + r.capacity, 0),
    [selectedRooms],
  );

  const roomSubtotal = useMemo(
    () =>
      selectedRooms.reduce((sum, r) => sum + r.hourlyRate, 0) * durationHours,
    [selectedRooms, durationHours],
  );

  const addonSubtotal = useMemo(
    () => selectedAddons.reduce((sum, a) => sum + a.price, 0),
    [selectedAddons],
  );

  const totalAmount = roomSubtotal + addonSubtotal;
  const voucherDiscount = appliedVoucher
    ? Math.min(appliedVoucher.value, totalAmount)
    : 0;
  const finalAmount = Math.max(0, totalAmount - voucherDiscount);

  const handleApplyVoucher = async () => {
    setVoucherError(null);
    const trimmed = voucherInput.trim().toUpperCase();
    if (!trimmed) {
      setVoucherError("Masukkan kode voucher terlebih dahulu.");
      return;
    }
    setIsCheckingVoucher(true);
    const res = await previewBookingVoucherAction(trimmed);
    setIsCheckingVoucher(false);
    if (!res.success) {
      setAppliedVoucher(null);
      setVoucherError(res.error);
      return;
    }
    setAppliedVoucher(res.voucher);
    setVoucherInput(res.voucher.code);
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setVoucherInput("");
    setVoucherError(null);
  };

  const matchedConfiguration = useMemo(
    () =>
      roomConfigurations.find((cfg) =>
        sameIdSet(cfg.roomIds, selectedRoomIds),
      ) ?? null,
    [roomConfigurations, selectedRoomIds],
  );

  const activeGallery = useMemo(() => {
    if (matchedConfiguration && matchedConfiguration.images.length > 0) {
      return {
        title: matchedConfiguration.name,
        subtitle: matchedConfiguration.description,
        images: matchedConfiguration.images,
      };
    }

    const fallbackImages = Array.from(
      new Set(
        selectedRooms.flatMap((r) =>
          r.images.length > 0 ? r.images : r.imageUrl ? [r.imageUrl] : [],
        ),
      ),
    );
    if (fallbackImages.length === 0) return null;

    return {
      title: selectedRooms.map((r) => r.name).join(" + ") || "Galeri Ruangan",
      subtitle: selectedRooms.length === 1 ? selectedRooms[0].areaFloor : null,
      images: fallbackImages,
    };
  }, [matchedConfiguration, selectedRooms]);

  const selectConfiguration = (cfg: RoomConfigurationOption) => {
    const hasConflict = cfg.roomIds.some((id) => roomConflictMap.has(id));
    if (hasConflict) return;
    setSelectedRoomIds(cfg.roomIds);
  };

  const toggleRoom = (roomId: string) => {
    if (roomConflictMap.has(roomId)) return;
    setErrorMessage(null);

    const clickedRoom = rooms.find((r) => r.id === roomId);
    if (!clickedRoom) return;

    if (selectedRoomIds.includes(roomId)) {
      setSelectedRoomIds((prev) => prev.filter((id) => id !== roomId));
      return;
    }

    // Jika memilih GKR atau sebelumnya GKR terpilih, otomatis ganti pilihan ke ruangan tersebut
    const hasGkrSelected = selectedRooms.some((r) => r.slug === "gkr");
    if (clickedRoom.slug === "gkr" || hasGkrSelected) {
      setSelectedRoomIds([roomId]);
      return;
    }

    const nextIds = [...selectedRoomIds, roomId];
    const nextSlugs = rooms
      .filter((r) => nextIds.includes(r.id))
      .map((r) => r.slug);
    const check = validateRoomCombination(nextSlugs);
    if (!check.valid) {
      setErrorMessage(check.error ?? "Kombinasi ruangan tidak valid.");
      return;
    }

    setSelectedRoomIds(nextIds);
  };

  const toggleAddon = (addonId: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId)
        ? prev.filter((id) => id !== addonId)
        : [...prev, addonId],
    );
  };

  const handleGoToStep2 = () => {
    setErrorMessage(null);
    if (isLoadingSlots) {
      setErrorMessage(
        "Sedang memuat ketersediaan ruangan. Mohon tunggu sebentar.",
      );
      return;
    }
    if (slotFetchError) {
      setErrorMessage(
        "Muat ulang ketersediaan ruangan terlebih dahulu sebelum melanjutkan.",
      );
      return;
    }
    if (selectedRoomIds.length === 0) {
      setErrorMessage("Pilih minimal 1 ruangan yang tersedia.");
      return;
    }
    if (!roomCombinationCheck.valid) {
      setErrorMessage(
        roomCombinationCheck.error ?? "Kombinasi ruangan tidak valid.",
      );
      return;
    }
    if (guestCount.trim()) {
      const n = Number(guestCount);
      if (Number.isInteger(n) && totalCapacity > 0 && n > totalCapacity) {
        setGuestCount(String(totalCapacity));
      }
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    const parsedGuestCount = guestCount.trim() ? Number(guestCount) : undefined;
    if (
      parsedGuestCount !== undefined &&
      (!Number.isInteger(parsedGuestCount) ||
        parsedGuestCount < 1 ||
        parsedGuestCount > totalCapacity)
    ) {
      setErrorMessage(
        `Jumlah tamu harus antara 1 hingga ${totalCapacity} orang sesuai kapasitas ruangan.`,
      );
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await createBookingAction({
        date: selectedDate,
        startHour,
        durationHours,
        roomIds: selectedRoomIds,
        guestCount: parsedGuestCount,
        addons: selectedAddonIds.map((id) => ({ addonId: id, quantity: 1 })),
        guestName,
        guestPhone,
        guestEmail,
        notes,
        redemptionId: appliedVoucher?.id,
      });

      if (!res.success) {
        setErrorMessage(res.error);
        setIsSubmitting(false);
        return;
      }

      router.push(`/reservasi/${res.code}`);
    } catch {
      setErrorMessage(
        "Koneksi ke server terputus saat menahan slot. Silakan coba lagi.",
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-6 pb-8 pt-4 md:px-8">
      {step === 2 && (
        <BackButton
          label="Kembali"
          onClick={() => {
            setErrorMessage(null);
            setStep(1);
          }}
        />
      )}

      {/* Title & Stepper */}
      <div className="space-y-1.5">
        <h1 className="font-serif text-[28px] font-semibold leading-tight text-kaktus-text">
          {step === 1 ? "Reservasi ruangan" : "Data tamu"}
        </h1>
        <p className="text-xs font-medium tracking-wide text-kaktus-green flex items-center gap-3">
          <span className={step === 1 ? "font-semibold" : "opacity-60"}>
            01 Pilih ruang
          </span>
          <span className="text-kaktus-muted">·</span>
          <span className={step === 2 ? "font-semibold" : "opacity-60"}>
            02 Data tamu
          </span>
          <span className="text-kaktus-muted">·</span>
          <span className="opacity-60">03 Konfirmasi</span>
        </p>
      </div>

      {errorMessage && (
        <div className="rounded-[12px] border border-kaktus-danger/30 bg-kaktus-danger-dark p-3.5 text-xs text-kaktus-danger">
          {errorMessage}
        </div>
      )}

      {step === 1 ? (
        <div className="space-y-5 md:grid md:grid-cols-2 md:items-start md:gap-6 md:space-y-0">
          <div className="space-y-5 md:col-start-1 md:row-start-1">
            {/* Tanggal & Waktu */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-[17px] font-semibold text-kaktus-text">
                  Tanggal &amp; waktu
                </h2>
                <span className="text-xs text-kaktus-muted">
                  {formatLongDate(selectedDate)}
                </span>
              </div>

              <BookingCalendar
                visibleMonth={visibleMonth}
                selectedDate={selectedDate}
                minDate={initialDate}
                bookedDates={monthBookedCache[visibleMonth] ?? {}}
                isLoadingMonth={isLoadingMonth}
                onSelectDate={(nextDate) => {
                  hasUserChangedDateRef.current = true;
                  setSelectedDate(nextDate);
                }}
                onChangeMonth={setVisibleMonth}
              />

              {/* Durasi */}
              <div className="space-y-2 pt-1">
                <Label className="block">Durasi</Label>
                <div className="grid grid-cols-4 gap-2">
                  {DURATIONS.map((dur) => (
                    <button
                      key={dur}
                      type="button"
                      onClick={() => {
                        setDurationHours(dur);
                        const maxStart = RESERVATION_CLOSE_HOUR - dur;
                        if (startHour > maxStart) {
                          setStartHour(maxStart);
                        }
                      }}
                      className={cn(
                        "h-10 rounded-[12px] text-xs font-semibold transition-colors",
                        durationHours === dur
                          ? "bg-kaktus-green-active text-kaktus-text"
                          : "bg-kaktus-surface border border-kaktus-border text-kaktus-muted hover:text-kaktus-text",
                      )}
                    >
                      {dur} jam
                    </button>
                  ))}
                </div>
              </div>

              {/* Slot Waktu */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label className="block">Slot waktu (WIB)</Label>
                  <span className="text-xs tabular-nums text-kaktus-muted">
                    08.00–21.00 WIB
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {availableStartHours.map((hour) => {
                    const isSelected = startHour === hour;
                    const isBusy = conflictingStartHours.has(hour);
                    return (
                      <button
                        key={hour}
                        type="button"
                        onClick={() => setStartHour(hour)}
                        className={cn(
                          "flex flex-col items-center justify-center rounded-[14px] py-3 px-3 text-xs font-semibold transition-colors text-center",
                          isSelected
                            ? "bg-kaktus-green-active text-kaktus-text"
                            : isBusy
                              ? "bg-kaktus-amber-dark/40 border border-kaktus-amber/40 text-kaktus-amber hover:bg-kaktus-amber-dark/60"
                              : "bg-kaktus-surface border border-kaktus-border text-kaktus-text hover:bg-kaktus-surface-hover",
                        )}
                      >
                        <span className="tabular-nums">
                          {formatHourRange(hour, durationHours)}
                        </span>
                        {isBusy && (
                          <span
                            className={cn(
                              "mt-0.5 text-xs font-medium",
                              isSelected
                                ? "text-kaktus-amber"
                                : "text-kaktus-amber",
                            )}
                          >
                            Ruangan terpilih terisi
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Add-on per sesi */}
            {addons.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="font-serif text-[17px] font-semibold text-kaktus-text">
                  Add-on per sesi
                </h2>
                <div className="space-y-2">
                  {addons.map((addon) => {
                    const isChecked = selectedAddonIds.includes(addon.id);
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        onClick={() => toggleAddon(addon.id)}
                        className="w-full flex items-center justify-between rounded-[12px] py-2 px-1 text-xs hover:bg-kaktus-surface/60 transition-colors"
                      >
                        <span
                          className={cn(
                            "flex items-center gap-2.5",
                            isChecked
                              ? "text-kaktus-text font-medium"
                              : "text-kaktus-muted",
                          )}
                        >
                          <span
                            className={cn(
                              "inline-flex h-4 w-4 items-center justify-center rounded-[4px] border",
                              isChecked
                                ? "border-kaktus-green bg-kaktus-green text-kaktus-green-ink"
                                : "border-kaktus-muted/50",
                            )}
                          >
                            {isChecked && <Check className="h-3 w-3" />}
                          </span>
                          {addon.name}
                        </span>
                        <span className="font-semibold tabular-nums text-kaktus-text">
                          {formatRupiah(addon.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
          <div className="space-y-5 md:col-start-2 md:row-start-1">
            {/* Pilih & Gabungkan Ruangan */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-[17px] font-semibold text-kaktus-text">
                  Pilih &amp; gabungkan ruangan
                </h2>
                {isLoadingSlots && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-kaktus-green" />
                )}
              </div>

              {slotFetchError && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-kaktus-danger/35 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {slotFetchError}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSlotRefreshNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-kaktus-danger/40 px-2.5 py-1 text-xs font-semibold hover:bg-kaktus-danger/10"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Coba lagi
                  </button>
                </div>
              )}

              {roomConfigurations.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-kaktus-muted">
                    Pilih cepat kategori ruangan
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {roomConfigurations.map((cfg) => {
                      const isActive = sameIdSet(cfg.roomIds, selectedRoomIds);
                      const hasConflict = cfg.roomIds.some((id) =>
                        roomConflictMap.has(id),
                      );
                      const shortLabel = cfg.name.replace(" Configuration", "");
                      return (
                        <button
                          key={cfg.id}
                          type="button"
                          disabled={hasConflict}
                          onClick={() => selectConfiguration(cfg)}
                          className={cn(
                            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                            hasConflict
                              ? "border-kaktus-border/40 bg-kaktus-surface-alt text-kaktus-muted/50 cursor-not-allowed"
                              : isActive
                                ? "border-kaktus-green bg-kaktus-green-active text-kaktus-text"
                                : "border-kaktus-border bg-kaktus-surface text-kaktus-muted hover:text-kaktus-text",
                          )}
                        >
                          {shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2.5 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
                {rooms.map((room) => {
                  const conflictRange = roomConflictMap.get(room.id);
                  const isBooked = Boolean(conflictRange);
                  const isSelected = selectedRoomIds.includes(room.id);
                  const thumb = room.imageUrl ?? room.images[0] ?? null;

                  return (
                    <button
                      key={room.id}
                      type="button"
                      disabled={isBooked}
                      onClick={() => toggleRoom(room.id)}
                      className={cn(
                        "w-full text-left rounded-[16px] border p-3.5 transition-colors flex items-center gap-3",
                        isBooked
                          ? "border-kaktus-border/60 bg-kaktus-surface-alt opacity-65 cursor-not-allowed"
                          : isSelected
                            ? "border-kaktus-green/60 bg-kaktus-green-tint"
                            : "border-kaktus-border bg-kaktus-surface hover:bg-kaktus-surface-hover",
                      )}
                    >
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[12px] border border-kaktus-border bg-kaktus-surface-alt flex items-center justify-center">
                        {thumb ? (
                          <Image
                            src={encodeURI(thumb)}
                            alt={room.name}
                            fill
                            sizes="56px"
                            unoptimized={!thumb.startsWith("/")}
                            className="object-cover"
                          />
                        ) : (
                          <ImageOff className="h-4 w-4 text-kaktus-muted/60" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-serif text-[15px] font-semibold text-kaktus-text flex items-center gap-2 min-w-0">
                            <span
                              className={cn(
                                "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border text-xs",
                                isSelected
                                  ? "border-kaktus-green bg-kaktus-green text-kaktus-green-ink"
                                  : "border-kaktus-muted/50",
                              )}
                            >
                              {isSelected && <Check className="h-3 w-3" />}
                            </span>
                            <span className="truncate">
                              {room.name} · {room.capacity} orang
                            </span>
                          </span>
                        </div>

                        {isBooked ? (
                          <p className="text-xs text-kaktus-danger">
                            Terisi pada {conflictRange}
                          </p>
                        ) : (
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-semibold tabular-nums text-kaktus-muted">
                              {formatRupiah(room.hourlyRate)} / jam
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              {room.images.length > 0 && (
                                <span className="text-xs text-kaktus-muted">
                                  {room.images.length} foto
                                </span>
                              )}
                              {isSelected && (
                                <span className="font-semibold text-kaktus-green">
                                  Terpilih
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedRooms.length > 1 && (
                <div className="rounded-[12px] bg-kaktus-green-dark/60 border border-kaktus-green/30 p-3 text-xs text-kaktus-green space-y-0.5">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    Gabungkan {selectedRooms.map((r) => r.name).join(" & ")} ·
                    kapasitas {totalCapacity} orang
                  </p>
                  <p className="opacity-85">
                    Partisi dibuka; tarif per ruangan tetap dihitung.
                  </p>
                </div>
              )}

              {activeGallery && (
                <Card>
                  <CardContent className="p-3.5">
                    <RoomImageGallery
                      title={activeGallery.title}
                      subtitle={activeGallery.subtitle}
                      images={activeGallery.images}
                    />
                  </CardContent>
                </Card>
              )}
            </section>
          </div>

          {/* Rincian Biaya */}
          <Card className="md:col-span-2">
            <CardContent className="p-4 space-y-3">
              <h3 className="font-serif text-base font-semibold text-kaktus-text">
                Rincian biaya
              </h3>
              <PriceBreakdown
                roomSubtotal={roomSubtotal}
                addonSubtotal={addonSubtotal}
                total={totalAmount}
              />
            </CardContent>
          </Card>

          <div className="space-y-2.5">
            {selectedRooms.length > 0 && roomCombinationCheck.valid && (
              <p className="text-xs text-kaktus-green">
                Konfigurasi terpilih:{" "}
                <span className="font-semibold">
                  {getRoomCombinationLabel(selectedRooms.map((r) => r.slug))}
                </span>
              </p>
            )}
            {!roomCombinationCheck.valid && roomCombinationCheck.error && (
              <div className="rounded-[12px] border border-kaktus-danger/35 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
                {roomCombinationCheck.error}
              </div>
            )}
            {errorMessage && step === 1 && (
              <div className="rounded-[12px] border border-kaktus-danger/35 bg-kaktus-danger-dark p-3 text-xs text-kaktus-danger">
                {errorMessage}
              </div>
            )}
            <Button
              type="button"
              className="w-full"
              onClick={handleGoToStep2}
              disabled={
                selectedRoomIds.length === 0 || !roomCombinationCheck.valid
              }
            >
              Lanjut isi data tamu
            </Button>
            <p className="text-center text-xs text-kaktus-muted">
              Lihat ketersediaan dan reservasi tanpa login.
            </p>
          </div>

          <div className="pt-2 border-t border-kaktus-border/60 text-center md:col-span-2">
            <Link
              href="/reservasi/cek"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-kaktus-green hover:underline"
            >
              <Search className="h-3.5 w-3.5" />
              Sudah punya kode booking? Cek status reservasi
            </Link>
          </div>
        </div>
      ) : (
        /* STEP 2: DATA TAMU */
        <form
          onSubmit={handleSubmitBooking}
          className="max-w-[720px] space-y-5"
        >
          {/* Ringkasan Ruangan Terpilih */}
          <Card>
            <CardContent className="p-4 flex items-center gap-3">
              {activeGallery?.images[0] && (
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[12px] border border-kaktus-border">
                  <Image
                    src={encodeURI(activeGallery.images[0])}
                    alt={activeGallery.title}
                    fill
                    sizes="56px"
                    unoptimized={!activeGallery.images[0].startsWith("/")}
                    className="object-cover"
                  />
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <h3 className="font-serif text-base font-semibold text-kaktus-text">
                  {matchedConfiguration
                    ? matchedConfiguration.name.replace(" Configuration", "")
                    : selectedRooms.map((r) => r.name).join(" + ")}
                </h3>
                <p className="text-xs text-kaktus-muted">
                  {formatLongDate(selectedDate)}
                </p>
                <p className="text-xs text-kaktus-muted">
                  {formatHourRange(startHour, durationHours)} · {durationHours}{" "}
                  jam · {totalCapacity} orang
                </p>
              </div>
            </CardContent>
          </Card>

          {currentUser?.name ? (
            <p className="text-xs text-kaktus-green leading-relaxed">
              Anda masuk sebagai {currentUser.name}. Data akun sudah terisi dan
              tetap dapat diedit.
            </p>
          ) : (
            <p className="text-xs text-kaktus-muted leading-relaxed">
              Reservasi sebagai tamu? Isi Nama dan WhatsApp tanpa membuat akun.
            </p>
          )}

          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="guestName">Nama *</Label>
              <Input
                id="guestName"
                required
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Contoh: Arya Satria"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="guestPhone">WhatsApp *</Label>
              <Input
                id="guestPhone"
                type="tel"
                required
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                placeholder="0812 3456 7890"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="guestCount">
                Perkiraan jumlah tamu (maks. {totalCapacity} orang)
              </Label>
              <Input
                id="guestCount"
                type="number"
                min={1}
                max={totalCapacity}
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
                placeholder={`Contoh: ${Math.min(8, totalCapacity)}`}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="guestEmail">Email (opsional)</Label>
              <Input
                id="guestEmail"
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder="nama@domain.com"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notes">Catatan (opsional)</Label>
              <Input
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kebutuhan khusus atau layout meja"
              />
            </div>

            {currentUser?.name ? (
              <div className="space-y-1.5">
                <Label htmlFor="voucherCode">
                  Kode Voucher Member (opsional)
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="voucherCode"
                    value={voucherInput}
                    onChange={(e) => {
                      setVoucherInput(e.target.value.toUpperCase());
                      if (voucherError) setVoucherError(null);
                    }}
                    disabled={Boolean(appliedVoucher) || isCheckingVoucher}
                    placeholder="Contoh: VCR-8X2KP"
                    className="font-mono uppercase"
                  />
                  {appliedVoucher ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleRemoveVoucher}
                    >
                      Hapus
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={isCheckingVoucher || !voucherInput.trim()}
                      onClick={handleApplyVoucher}
                    >
                      {isCheckingVoucher ? "Cek..." : "Terapkan"}
                    </Button>
                  )}
                </div>
                {appliedVoucher && (
                  <p className="text-xs text-kaktus-green">
                    Voucher {appliedVoucher.tierName} ({appliedVoucher.code})
                    diterapkan - hemat {formatRupiah(voucherDiscount)}.
                  </p>
                )}
                {voucherError && (
                  <p className="text-xs text-kaktus-danger">{voucherError}</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-kaktus-muted">
                Punya voucher dari tukar poin?{" "}
                <Link href="/login" className="text-kaktus-green underline">
                  Masuk sebagai member
                </Link>{" "}
                untuk memakainya.
              </p>
            )}
          </div>

          <Card>
            <CardContent className="p-4 space-y-3">
              <h3 className="font-serif text-base font-semibold text-kaktus-text">
                Rincian biaya
              </h3>
              <PriceBreakdown
                roomSubtotal={roomSubtotal}
                addonSubtotal={addonSubtotal}
                discount={voucherDiscount}
                total={finalAmount}
              />
            </CardContent>
          </Card>

          <div className="space-y-2.5">
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menahan slot...
                </>
              ) : (
                `Tahan slot selama ${holdDurationMinutes} menit`
              )}
            </Button>
            <p className="text-center text-xs text-kaktus-muted">
              Pembayaran dipandu admin lewat WhatsApp.
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
