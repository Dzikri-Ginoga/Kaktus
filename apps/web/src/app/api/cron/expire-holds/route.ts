import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { expireDueHolds } from "@/features/booking/services/hold-expiry";
import { cleanupExpiredRateLimits } from "@/lib/rate-limit";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(
  request: Request,
): { ok: true } | { ok: false; status: number } {
  const secret = process.env.CRON_SECRET;
  if (!secret) return { ok: false, status: 503 };
  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, status: 401 };
  }
  return { ok: true };
}

async function handle(request: Request) {
  const authResult = isAuthorized(request);
  if (!authResult.ok) {
    return NextResponse.json(
      {
        ok: false,
        error:
          authResult.status === 503
            ? "CRON_SECRET not configured"
            : "Unauthorized",
      },
      { status: authResult.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Cek apakah cron dinonaktifkan
  const cronSetting = await db.systemSetting.findUnique({
    where: { key: "auto_cancel_expired_holds" },
    select: { value: true },
  });

  if (cronSetting?.value === "false") {
    return NextResponse.json(
      {
        ok: false,
        message: "Hold expiry cron dinonaktifkan oleh pengaturan sistem.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const expired = await expireDueHolds();
  const cleanedRateLimits = await cleanupExpiredRateLimits();
  return NextResponse.json(
    { ok: true, expired, cleanedRateLimits },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
