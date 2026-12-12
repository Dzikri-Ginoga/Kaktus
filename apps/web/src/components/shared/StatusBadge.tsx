import React from "react";
import { BookingStatus, PaymentStatus, ValidationStatus } from "@prisma/client";
import { Badge, type BadgeProps } from "@/components/ui/badge";

type StatusType = BookingStatus | PaymentStatus | ValidationStatus;

const STATUS_VARIANTS: Record<
  StatusType,
  { label: string; variant: BadgeProps["variant"] }
> = {
  // BookingStatus
  HOLD: { label: "Menunggu Pembayaran", variant: "warning" },
  CONFIRMED: { label: "Terkonfirmasi", variant: "success" },
  COMPLETED: { label: "Selesai", variant: "teal" },
  EXPIRED: { label: "Kedaluwarsa", variant: "danger" },
  CANCELLED: { label: "Dibatalkan", variant: "danger" },

  // PaymentStatus
  PENDING: { label: "Menunggu", variant: "warning" },
  PAID: { label: "Lunas", variant: "success" },
  FAILED: { label: "Gagal", variant: "danger" },
  REFUNDED: { label: "Dikembalikan", variant: "muted" },

  // ValidationStatus
  VALID: { label: "Valid", variant: "success" },
  TANPA_JADWAL: { label: "Tanpa Jadwal", variant: "warning" },
  BUKAN_PETUGAS: { label: "Bukan Petugas", variant: "danger" },
  DI_LUAR_JAM: { label: "Di Luar Jam", variant: "warning" },
  MERAGUKAN: { label: "Perlu Dicek", variant: "warning" },
};

interface StatusBadgeProps {
  status: StatusType;
  label?: string;
  className?: string;
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const config = STATUS_VARIANTS[status] ?? {
    label: status,
    variant: "default" as const,
  };

  return (
    <Badge variant={config.variant} className={className}>
      {label ?? config.label}
    </Badge>
  );
}
