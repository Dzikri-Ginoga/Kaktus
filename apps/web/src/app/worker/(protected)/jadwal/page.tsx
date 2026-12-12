import { auth } from "@/lib/auth";
import { getWorkerData } from "@/features/worker/queries/worker-queries";
import { formatJakartaDate, formatJakartaTime } from "@/lib/time";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/StatusBadge";

export default async function WorkerSchedulePage() {
  const session = await auth();
  const { shifts, reports } = await getWorkerData(session!.user.id);
  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-kaktus-green">
          Jadwal & riwayat
        </p>
        <h1 className="mt-2 font-serif text-2xl font-semibold">Tugas worker</h1>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>Shift 7 hari ke depan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {shifts
            .filter((shift) => shift.endsAt >= new Date())
            .map((shift) => (
              <div
                key={shift.id}
                className="rounded-xl border border-kaktus-border p-4"
              >
                <p className="font-semibold">
                  {shift.room?.name ?? "Patroli umum"}
                </p>
                <p className="mt-1 text-xs text-kaktus-muted">
                  {shift.shiftName} · {formatJakartaDate(shift.startsAt)}
                </p>
                <p className="mt-2 text-xs text-kaktus-green">
                  {formatJakartaTime(shift.startsAt)} –{" "}
                  {formatJakartaTime(shift.endsAt)}
                </p>
                {shift.notes && (
                  <p className="mt-2 text-xs text-kaktus-muted">
                    {shift.notes}
                  </p>
                )}
              </div>
            ))}
          {!shifts.some((shift) => shift.endsAt >= new Date()) && (
            <p className="text-xs text-kaktus-muted">
              Tidak ada shift mendatang.
            </p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Riwayat tugas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {reports.map((report) => (
            <div
              key={report.id}
              className="flex items-center justify-between gap-2 border-b border-kaktus-border pb-3 last:border-0"
            >
              <div>
                <p className="text-sm">{report.room?.name ?? "Ruangan"}</p>
                <p className="text-xs text-kaktus-muted">
                  {formatJakartaDate(report.createdAt)} ·{" "}
                  {formatJakartaTime(report.createdAt)}
                </p>
              </div>
              <StatusBadge status={report.validationStatus} />
            </div>
          ))}
          {!reports.length && (
            <p className="text-xs text-kaktus-muted">Riwayat masih kosong.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
