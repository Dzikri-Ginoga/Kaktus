export const RESERVATION_OPEN_HOUR = 8;
export const RESERVATION_CLOSE_HOUR = 21;

export function getAvailableStartHours(durationHours: number): number[] {
  const maxStart =
    RESERVATION_CLOSE_HOUR - Math.max(1, Math.floor(durationHours));
  const hours: number[] = [];
  for (let h = RESERVATION_OPEN_HOUR; h <= maxStart; h += 1) {
    hours.push(h);
  }
  return hours;
}

export function validateReservationHours(
  startHour: number,
  durationHours: number,
): { valid: true } | { valid: false; error: string } {
  if (
    !Number.isInteger(startHour) ||
    startHour < RESERVATION_OPEN_HOUR ||
    startHour >= RESERVATION_CLOSE_HOUR
  ) {
    return {
      valid: false,
      error: "Jam mulai reservasi tersedia pukul 08.00–20.00 WIB.",
    };
  }
  if (!Number.isInteger(durationHours) || durationHours < 1) {
    return {
      valid: false,
      error: "Durasi reservasi minimal 1 jam.",
    };
  }
  if (startHour + durationHours > RESERVATION_CLOSE_HOUR) {
    return {
      valid: false,
      error: "Reservasi ruangan maksimal selesai pukul 21.00 WIB.",
    };
  }
  return { valid: true };
}
