import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { getAdminShiftCountsByDate } from "@/features/admin/queries/admin-queries";

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.ADMIN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
