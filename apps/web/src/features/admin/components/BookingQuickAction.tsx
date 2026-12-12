"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { BookingStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { updateBookingStatusAction } from "@/features/admin/actions/admin-actions";

export function BookingQuickAction({
  bookingId,
  status,
  invoiceNumber,
  hasPaid = false,
}: {
  bookingId: string;
  status: BookingStatus;
  invoiceNumber?: string | null;
  hasPaid?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const act = (next: "COMPLETED" | "CANCELLED") => {
    setError(null);
    startTransition(async () => {
      const res = await updateBookingStatusAction({ bookingId, status: next });
      setConfirmCancelOpen(false);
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
            disabled={pending || hasPaid}
            title={
              hasPaid
                ? "Booking sudah memiliki pembayaran. Proses pembatalan/refund melalui halaman Detail."
                : "Batalkan reservasi"
            }
            onClick={() => setConfirmCancelOpen(true)}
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

      <ConfirmDialog
        open={confirmCancelOpen}
        title="Batalkan Reservasi?"
        description="Slot ruangan akan dilepas dan reservasi akan berstatus CANCELLED. Lanjutkan?"
        confirmLabel="Ya, Batalkan"
        variant="danger"
        loading={pending}
        onCancel={() => setConfirmCancelOpen(false)}
        onConfirm={() => act("CANCELLED")}
      />
    </div>
  );
}
