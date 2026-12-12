import { ValidationStatus } from "@prisma/client";

export interface ShiftCandidate {
  id: string;
  roomId: string | null;
  startsAt: Date;
  endsAt: Date;
}

/**
 * Resolves worker shift validation status for a scanned room.
 * - General patrol shifts (`roomId: null`) are valid for any active room.
 * - For back-to-back shifts, prioritizes a shift that is currently active at `now`.
 */
export function resolveShiftValidation<T extends ShiftCandidate>(
  nearbyShifts: T[],
  roomId: string,
  now: Date,
): { shift: T | null; status: ValidationStatus } {
  if (nearbyShifts.length === 0) {
    return { shift: null, status: ValidationStatus.TANPA_JADWAL };
  }

  const matchingShifts = nearbyShifts.filter(
    (item) => item.roomId === roomId || item.roomId === null,
  );
  if (matchingShifts.length === 0) {
    return { shift: null, status: ValidationStatus.BUKAN_PETUGAS };
  }

  const activeMatching = matchingShifts.filter(
    (item) => item.startsAt <= now && item.endsAt >= now,
  );
  const activeShift =
    activeMatching.find((item) => item.roomId === roomId) ??
    activeMatching.find((item) => item.roomId === null) ??
    null;

  if (activeShift) {
    return { shift: activeShift, status: ValidationStatus.VALID };
  }

  const fallbackShift =
    matchingShifts.find((item) => item.roomId === roomId) ??
    matchingShifts[0] ??
    null;

  return { shift: fallbackShift, status: ValidationStatus.DI_LUAR_JAM };
}
