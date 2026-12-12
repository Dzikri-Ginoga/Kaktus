/**
 * Time and Timezone utilities for Kaktus Coffee.
 * Standard: Database stores all timestamps in UTC (Timestamptz).
 * Presentation and business rules are anchored to Asia/Jakarta (WIB, UTC+7).
 */

export const BUSINESS_TIMEZONE = "Asia/Jakarta";
export const HOLD_DURATION_MINUTES = 45;

/**
 * Returns the current date/time in Asia/Jakarta timezone.
 */
export function nowInJakarta(): Date {
  return new Date();
}

/**
 * Computes the expiration time for a booking HOLD status.
 */
export function calculateHoldExpiresAt(
  fromDate: Date = new Date(),
  holdMinutes: number = HOLD_DURATION_MINUTES,
): Date {
  const safeMinutes =
    Number.isFinite(holdMinutes) && holdMinutes > 0
      ? holdMinutes
      : HOLD_DURATION_MINUTES;
  return new Date(fromDate.getTime() + safeMinutes * 60 * 1000);
}

/**
 * Formats a date into YYYYMMDD string anchored to Asia/Jakarta (WIB).
 */
export function getJakartaDateCompact(date: Date = new Date()): string {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return ymd.replaceAll("-", "");
}

/**
 * Computes UTC Date bounds for a day (or N-day span) anchored to Asia/Jakarta (WIB, UTC+7).
 */
export function getJakartaDayBounds(
  date: Date = new Date(),
  daysSpan: number = 1,
): { start: Date; end: Date } {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  const start = new Date(`${ymd}T00:00:00+07:00`);
  const end = new Date(start.getTime() + daysSpan * 24 * 60 * 60 * 1000);
  return { start, end };
}

/**
 * Checks whether a hold expiration timestamp has passed.
 */
export function isHoldExpired(holdExpiresAt: Date | null): boolean {
  if (!holdExpiresAt) return false;
  return new Date().getTime() > new Date(holdExpiresAt).getTime();
}

/**
 * Formats a UTC date into Asia/Jakarta readable date string.
 * @example "23 Nov 2026"
 */
export function formatJakartaDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: BUSINESS_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

/**
 * Formats a UTC date into Asia/Jakarta readable time string.
 * @example "14:00 WIB"
 */
export function formatJakartaTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const timeStr = new Intl.DateTimeFormat("id-ID", {
    timeZone: BUSINESS_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);

  return `${timeStr} WIB`;
}

/**
 * Formats date and time range for booking slots.
 * @example "Senin, 23 Nov 2026 (14:00 - 16:00 WIB)"
 */
export function formatBookingSlotRange(
  startsAt: Date | string,
  endsAt: Date | string,
): string {
  const start = typeof startsAt === "string" ? new Date(startsAt) : startsAt;
  const end = typeof endsAt === "string" ? new Date(endsAt) : endsAt;

  const datePart = new Intl.DateTimeFormat("id-ID", {
    timeZone: BUSINESS_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(start);

  const startTime = new Intl.DateTimeFormat("id-ID", {
    timeZone: BUSINESS_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(start);

  const endTime = new Intl.DateTimeFormat("id-ID", {
    timeZone: BUSINESS_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(end);

  return `${datePart} (${startTime} - ${endTime} WIB)`;
}
