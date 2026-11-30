import { NextRequest, NextResponse } from "next/server";
import { getBookedSlotsForDate } from "@/features/booking/queries/booking-queries";

export async function GET(request: NextRequest) {
  const date = request.nextUrl.searchParams.get("date");

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { error: "Parameter date (YYYY-MM-DD) wajib diisi." },
      { status: 400 },
    );
  }

  const slots = await getBookedSlotsForDate(date);
  return NextResponse.json({ slots });
}
