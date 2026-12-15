export const MAX_ATTEMPTS = 3;
export const MAX_AI_FAILURES = 5;

export function attemptLabel(
  attemptNumber: number,
  effectiveMaxAttempts: number,
): string {
  return `Percobaan ke-${attemptNumber} dari ${effectiveMaxAttempts}`;
}

export function getEffectiveMaxAttempts(
  baseMax: number,
  extraAttempts: number,
): number {
  return baseMax + Math.max(0, extraAttempts);
}
