import React from "react";
import { BookingStatus, PaymentStatus } from "@prisma/client";

interface StatusBadgeProps {
  status: BookingStatus | PaymentStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border bg-muted text-muted-foreground">
      {status}
    </span>
  );
}
