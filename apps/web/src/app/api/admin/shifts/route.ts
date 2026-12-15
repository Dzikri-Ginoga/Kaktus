import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { requireApiRole } from "@/lib/auth-guards";
import { getAdminShiftCountsByDate } from "@/features/admin/queries/admin-queries";

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function GET(request: Request) {
  const guard = await requireApiRole([Role.ADMIN]);
  if (!guard.ok) {
    return guard.response;
  }

  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") ?? undefined;
  if (month && !MONTH_PATTERN.test(month)) {
    return NextResponse.json(
      { error: "Format bulan tidak valid (YYYY-MM)." },
      { status: 400 },
    );
  }

  const counts = await getAdminShiftCountsByDate(month);
  return NextResponse.json({ counts });
}
