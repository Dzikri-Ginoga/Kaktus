import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ClipboardCheck,
  ScanLine,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { auth } from "@/lib/auth";
import { getWorkerData } from "@/features/worker/queries/worker-queries";
import { formatJakartaDate, formatJakartaTime } from "@/lib/time";

export default async function WorkerHomePage() {
  const session = await auth();
  const { worker, shifts, reports } = await getWorkerData(session!.user.id);
  const upcoming = shifts.filter((shift) => shift.endsAt >= new Date());
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-kaktus-green">
          Worker task
        </p>
        <h1 className="mt-2 font-serif text-2xl font-semibold">
          Halo, {worker?.name ?? "Worker"}
        </h1>
        <p className="mt-1 text-xs text-kaktus-muted">
          Jadwal dan checklist operasional.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Link href="/worker/jadwal">
          <Card className="h-full">
            <CardContent className="flex items-center gap-3 p-4">
              <CalendarDays className="h-5 w-5 text-kaktus-green" />
              <div>
                <p className="text-lg font-semibold">{upcoming.length}</p>
                <p className="text-[11px] text-kaktus-muted">Shift mendatang</p>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/worker/monitoring">
          <Card className="h-full">
            <CardContent className="flex items-center gap-3 p-4">
              <ClipboardCheck className="h-5 w-5 text-kaktus-green" />
              <div>
                <p className="text-lg font-semibold">{reports.length}</p>
                <p className="text-[11px] text-kaktus-muted">Laporan terbaru</p>
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>
      <Link
        href="/worker/scan"
        className="flex h-14 items-center justify-between rounded-xl bg-kaktus-green-solid px-4 font-semibold text-kaktus-green-ink"
      >
        <span className="flex items-center gap-2">
          <ScanLine className="h-5 w-5" />
          Scan QR ruangan
        </span>
        <ArrowRight className="h-4 w-4" />
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>Shift berikutnya</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {upcoming.slice(0, 3).map((shift) => (
            <div
              key={shift.id}
              className="rounded-xl border border-kaktus-border bg-kaktus-surface-alt p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">
                    {shift.room?.name ?? "Patroli umum"}
                  </p>
                  <p className="text-xs text-kaktus-muted">
                    {shift.shiftName} · {formatJakartaDate(shift.startsAt)}
                  </p>
                </div>
                <span className="text-[11px] text-kaktus-green">
                  {formatJakartaTime(shift.startsAt)}
                </span>
              </div>
              <p className="mt-2 text-xs text-kaktus-muted">
                {shift.notes ?? "Tidak ada catatan shift."}
              </p>
            </div>
          ))}
          {!upcoming.length && (
            <p className="text-xs text-kaktus-muted">
              Belum ada shift mendatang.
            </p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Riwayat laporan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {reports.slice(0, 5).map((report) => (
            <div
              key={report.id}
              className="flex items-center justify-between gap-2 border-b border-kaktus-border pb-3 last:border-0"
            >
              <div>
                <p className="text-sm">{report.room?.name ?? "Ruangan"}</p>
                <p className="text-[11px] text-kaktus-muted">
                  {formatJakartaDate(report.createdAt)} ·{" "}
                  {formatJakartaTime(report.createdAt)}
                </p>
              </div>
              <StatusBadge status={report.validationStatus} />
            </div>
          ))}
          {!reports.length && (
            <p className="text-xs text-kaktus-muted">Belum ada laporan.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
