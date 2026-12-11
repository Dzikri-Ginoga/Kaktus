import { NextRequest, NextResponse } from "next/server";
import {
  getBookedDateCountsForMonth,
  getBookedSlotsForDate,
} from "@/features/booking/queries/booking-queries";

export async function GET(request: NextRequest) {
  const month = request.nextUrl.searchParams.get("month");
  if (month !== null) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return NextResponse.json(
        { error: "Parameter month (YYYY-MM) tidak valid." },
        { status: 400 },
      );
    }
    const bookedDates = await getBookedDateCountsForMonth(month);
    return NextResponse.json({ bookedDates });
  }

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
