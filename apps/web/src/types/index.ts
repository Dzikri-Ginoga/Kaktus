import {
  Role,
  BookingStatus,
  PaymentStatus,
  PointReason,
  RedemptionStatus,
  ChainStatus,
  ValidationStatus,
} from "@prisma/client";

export type {
  Role,
  BookingStatus,
  PaymentStatus,
  PointReason,
  RedemptionStatus,
  ChainStatus,
  ValidationStatus,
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

export type MonitoringActionResponse =
  | {
      success: true;
      status: ValidationStatus;
      compliant: boolean;
      aiProcessed: boolean;
      reportId: string;
      chainStatus: ChainStatus;
      attemptNumber: number;
      canRetry: boolean;
      chainFinalized: boolean;
      escalated: boolean;
      retryReason: string | null;
      escalationReason: string | null;
      parentReportId: string | null;
      remainingAttempts: number;
    }
  | {
      success: false;
      error: string;
    };
