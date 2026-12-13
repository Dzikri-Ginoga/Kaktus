import { NextResponse } from "next/server";
import {
  refreshWorkerPerformanceSnapshot,
  verifyCronBearerToken,
} from "../../../../features/admin/services/worker-performance-cron";

export const dynamic = "force-dynamic";

async function handleCron(request: Request) {
  const auth = verifyCronBearerToken(
    request.headers.get("authorization"),
    process.env.CRON_SECRET,
  );
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = await refreshWorkerPerformanceSnapshot();
  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: result.error ?? "Gagal memperbarui snapshot performa pekerja",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      computedAt: result.summary?.periodEndIso,
      totals: result.summary?.totals,
      isDemoData: result.summary?.isDemoData ?? false,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
