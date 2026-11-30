export function isOverlapError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string } | null)?.code;
  return (
    code === "23P01" ||
    message.includes("23P01") ||
    message.includes("no_overlapping_active_room_bookings")
  );
}
