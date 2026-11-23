import {
  Role,
  BookingStatus,
  PaymentStatus,
  PointReason,
  RedemptionStatus,
} from "@prisma/client";

export type {
  Role,
  BookingStatus,
  PaymentStatus,
  PointReason,
  RedemptionStatus,
};

export interface MoneyBreakdown {
  roomSubtotal: number;
  addonSubtotal: number;
  discount: number;
  total: number;
}

export interface BookingSlotSelection {
  roomId: string;
  startsAt: Date;
  endsAt: Date;
}
