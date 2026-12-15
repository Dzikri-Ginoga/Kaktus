import { CleanlinessStatus, ChainStatus } from "@prisma/client";

// Pending reports: saved with attemptNumber but aiProcessed=false.
// Not counted in attempts. Next report increments from last processed attempt.
// Partial unique index ensures one pending per chain (normalized to root).

export type EscalationReason =
  "MAX_ATTEMPTS_REACHED" | "NEEDS_ADMIN_REVIEW" | "AI_FAILURE_LIMIT";

export type ChainOutcome = {
  chainStatus: ChainStatus;
  canRetry: boolean;
  retryReason: string | null;
  escalationReason: EscalationReason | null;
  finalized: boolean;
};

export function decideChainOutcome(
  aiStatus: CleanlinessStatus,
  attemptNumber: number,
  maxAttempts: number,
): ChainOutcome {
  if (aiStatus === CleanlinessStatus.CLEAN) {
    return {
      chainStatus: ChainStatus.FINALIZED_CLEAN,
      canRetry: false,
      retryReason: null,
      escalationReason: null,
      finalized: true,
    };
  }

  if (attemptNumber >= maxAttempts) {
    return {
      chainStatus: ChainStatus.ESCALATED,
      canRetry: false,
      retryReason: null,
      escalationReason:
        aiStatus === CleanlinessStatus.MERAGUKAN
          ? "NEEDS_ADMIN_REVIEW"
          : "MAX_ATTEMPTS_REACHED",
      finalized: false,
    };
  }

  return {
    chainStatus: ChainStatus.IN_PROGRESS,
    canRetry: true,
    retryReason: `AI_DETECTED_${aiStatus}`,
    escalationReason: null,
    finalized: false,
  };
}
