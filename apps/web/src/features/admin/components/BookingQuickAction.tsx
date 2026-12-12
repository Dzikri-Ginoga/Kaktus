"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { BookingStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { updateBookingStatusAction } from "@/features/admin/actions/admin-actions";

export function BookingQuickAction({
  bookingId,
  status,
  invoiceNumber,
  isPaid = false,
}: {
  bookingId: string;
  status: BookingStatus;
  invoiceNumber?: string | null;
  isPaid?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const act = (next: "CONFIRMED" | "COMPLETED" | "CANCELLED") => {
    setError(null);
    startTransition(async () => {
      const res = await updateBookingStatusAction({ bookingId, status: next });
      if (!res.success) setError(res.error);
    });
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <div className="inline-flex items-center gap-1.5">
        <Link
          href={`/admin/reservasi/${bookingId}`}
          className="inline-flex h-8 items-center rounded-lg border border-kaktus-border px-2.5 text-xs font-medium text-kaktus-text hover:bg-kaktus-surface-hover"
        >
          Detail
        </Link>
        {status === BookingStatus.HOLD && (
          <Button
            size="sm"
            disabled={pending || !isPaid}
            title={
              isPaid
                ? "Konfirmasi reservasi"
                : "Catat pelunasan di halaman Detail terlebih dahulu"
            }
            onClick={() => act("CONFIRMED")}
          >
            Konfirmasi
          </Button>
        )}
        {status === BookingStatus.CONFIRMED && (
          <Button size="sm" disabled={pending} onClick={() => act("COMPLETED")}>
            Selesai
          </Button>
        )}
        {(status === BookingStatus.HOLD ||
          status === BookingStatus.CONFIRMED) && (
          <Button
            size="sm"
            variant="danger"
            disabled={pending}
            onClick={() => act("CANCELLED")}
          >
            Batal
          </Button>
        )}
        {invoiceNumber && (
          <span className="rounded-lg border border-kaktus-border px-2 py-1 text-[11px] font-mono text-kaktus-muted">
            {invoiceNumber}
          </span>
        )}
      </div>
      {error && <span className="text-[11px] text-kaktus-danger">{error}</span>}
    </div>
  );
}
