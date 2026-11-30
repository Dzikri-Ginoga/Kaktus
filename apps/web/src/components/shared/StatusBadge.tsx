import React from "react";
import { BookingStatus, PaymentStatus, ValidationStatus } from "@prisma/client";
import { Badge, type BadgeProps } from "@/components/ui/badge";

type StatusType = BookingStatus | PaymentStatus | ValidationStatus;

const STATUS_VARIANTS: Record<
  StatusType,
  { label: string; variant: BadgeProps["variant"] }
> = {
  // BookingStatus
  HOLD: { label: "HOLD", variant: "warning" },
  CONFIRMED: { label: "CONFIRMED", variant: "success" },
  COMPLETED: { label: "COMPLETED", variant: "teal" },
  EXPIRED: { label: "EXPIRED", variant: "danger" },
  CANCELLED: { label: "CANCELLED", variant: "danger" },

  // PaymentStatus
  PENDING: { label: "PENDING", variant: "warning" },
  PAID: { label: "PAID", variant: "success" },
  FAILED: { label: "FAILED", variant: "danger" },
  REFUNDED: { label: "REFUNDED", variant: "muted" },

  // ValidationStatus
  VALID: { label: "VALID", variant: "success" },
  TANPA_JADWAL: { label: "TANPA JADWAL", variant: "warning" },
  BUKAN_PETUGAS: { label: "BUKAN PETUGAS", variant: "danger" },
  DI_LUAR_JAM: { label: "DI LUAR JAM", variant: "warning" },
  MERAGUKAN: { label: "MERAGUKAN", variant: "warning" },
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
