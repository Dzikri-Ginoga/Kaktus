"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { WorkerPerformanceSnapshotView } from "@/features/admin/queries/admin-queries";

const COLORS = {
  onTime: "#1f9d55",
  early: "#3b82f6",
  late: "#f9a825",
  missed: "#ef4444",
};

const TOOLTIP_STYLE = {
  backgroundColor: "#141414",
  borderColor: "#2a2a2a",
  borderRadius: "10px",
  color: "#f2f2ef",
  fontSize: "12px",
};

function formatWibDateTime(iso: string | null): string {
  if (!iso) return "Belum pernah diperbarui";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d) + " WIB"
  );
}

export function WorkerPerformanceDashboard({
  snapshot,
  periodLabel,
}: {
  snapshot: WorkerPerformanceSnapshotView;
  periodLabel?: string;
}) {
  const { summary, computedAtIso, lastAttemptAtIso, lastStatus, lastError } =
    snapshot;

  const isEmpty =
    !summary ||
    (summary.totals.expectedSlots === 0 &&
      summary.totals.totalReports === 0 &&
      summary.workers.length === 0);

  return (
    <div className="space-y-6">
      {/* Bar info periode & pembaruan */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-kaktus-border bg-kaktus-surface px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-kaktus-muted">
          <span className="font-medium text-kaktus-text">
            Periode:{" "}
            {periodLabel ?? `${summary?.windowDays ?? 30} hari terakhir`}
          </span>
          <span aria-hidden="true">•</span>
          <span>Terakhir diperbarui: {formatWibDateTime(computedAtIso)}</span>
          {summary?.config && (
            <>
              <span aria-hidden="true">•</span>
              <span>
                Jadwal cek tiap {summary.config.intervalMinutes} menit (batas
                tepat waktu ±{summary.config.toleranceMinutes} menit)
              </span>
            </>
          )}
        </div>
        {summary?.isDemoData && (
          <span className="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
            Data demo
          </span>
        )}
      </div>

      {/* Peringatan jika pembaruan terakhir gagal */}
      {lastStatus === "FAILED" && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-kaktus-danger/40 bg-kaktus-danger-dark/50 px-4 py-3 text-xs text-kaktus-text"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-kaktus-danger" />
          <div className="space-y-0.5">
            <p className="font-semibold text-kaktus-danger">
              Pembaruan otomatis terakhir gagal (
              {formatWibDateTime(lastAttemptAtIso)})
            </p>
            <p className="text-kaktus-muted">
              {summary
                ? "Menampilkan hasil ringkasan terakhir yang berhasil disimpan."
                : "Belum ada data ringkasan yang tersimpan."}{" "}
              {lastError ? `Detail: ${lastError}` : ""}
            </p>
          </div>
        </div>
      )}

      {/* Keadaan kosong */}
      {isEmpty ? (
        <Card className="border-kaktus-border bg-kaktus-surface">
          <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <Info className="h-8 w-8 text-kaktus-muted" />
            <p className="text-sm font-semibold text-kaktus-text">
              Belum ada data performa pekerja
            </p>
            <p className="max-w-md text-xs text-kaktus-muted">
              Ringkasan diperbarui otomatis setiap 1 jam dari jadwal shift dan
              laporan pengecekan ruangan dalam 30 hari terakhir.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* 4 Kartu Angka Besar */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="border-kaktus-border bg-kaktus-surface">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium text-kaktus-muted">
                  <CheckCircle2 className="h-3.5 w-3.5 text-kaktus-green" />
                  Pengecekan dilakukan
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-kaktus-text">
                  {summary.totals.coveragePct}%
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-kaktus-muted">
                {summary.totals.completedSlots} dari{" "}
                {summary.totals.expectedSlots} jadwal pengecekan
              </CardContent>
            </Card>

            <Card className="border-kaktus-border bg-kaktus-surface">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium text-kaktus-muted">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#1f9d55]" />
                  Tepat waktu
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#4ade80]">
                  {summary.totals.onTimePct}%
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-kaktus-muted">
                {summary.totals.onTimeReports} dari{" "}
                {summary.totals.expectedSlots} jadwal pengecekan
              </CardContent>
            </Card>

            <Card className="border-kaktus-border bg-kaktus-surface">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium text-kaktus-muted">
                  <Clock className="h-3.5 w-3.5 text-[#f9a825]" />
                  Terlambat
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#fbbf24]">
                  {summary.totals.latePct}%
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-kaktus-muted">
                {summary.totals.lateReports} dari {summary.totals.expectedSlots}{" "}
                jadwal pengecekan
              </CardContent>
            </Card>

            <Card className="border-kaktus-border bg-kaktus-surface">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1.5 text-xs font-medium text-kaktus-muted">
                  <XCircle className="h-3.5 w-3.5 text-[#ef4444]" />
                  Terlewat
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#f87171]">
                  {summary.totals.missedPct}%
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-kaktus-muted">
                {summary.totals.missedSlots} dari {summary.totals.expectedSlots}{" "}
                jadwal pengecekan
              </CardContent>
            </Card>
          </div>

          {/* Grafik 1 & Grafik 2 */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Grafik 1: Per Pekerja */}
            <Card className="border-kaktus-border bg-kaktus-surface">
              <CardHeader>
                <CardTitle className="text-base text-kaktus-text">
                  Bagaimana ketepatan pengecekan ruangan tiap pekerja?
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed text-kaktus-muted">
                  {summary.conclusions.workerChart}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={summary.workers}
                      margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                      <XAxis
                        dataKey="workerName"
                        tick={{ fill: "#a3a3a3", fontSize: 11 }}
                        interval={0}
                        angle={summary.workers.length > 5 ? -20 : 0}
                        textAnchor={
                          summary.workers.length > 5 ? "end" : "middle"
                        }
                        height={summary.workers.length > 5 ? 50 : 30}
                      />
                      <YAxis
                        tick={{ fill: "#a3a3a3", fontSize: 11 }}
                        allowDecimals={false}
                      />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar
                        dataKey="onTimeReports"
                        name="Tepat waktu"
                        fill={COLORS.onTime}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="earlyReports"
                        name="Terlalu cepat"
                        fill={COLORS.early}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="lateReports"
                        name="Terlambat"
                        fill={COLORS.late}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="missedSlots"
                        name="Terlewat"
                        fill={COLORS.missed}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Grafik 2: Per Jam WIB */}
            <Card className="border-kaktus-border bg-kaktus-surface">
              <CardHeader>
                <CardTitle className="text-base text-kaktus-text">
                  Pada jam berapa pengecekan ruangan paling sering terlewat?
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed text-kaktus-muted">
                  {summary.conclusions.hourlyChart}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={summary.hourlyMissed}
                      margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                      <XAxis
                        dataKey="hourLabel"
                        tick={{ fill: "#a3a3a3", fontSize: 11 }}
                      />
                      <YAxis
                        tick={{ fill: "#a3a3a3", fontSize: 11 }}
                        allowDecimals={false}
                      />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar
                        dataKey="completedSlots"
                        name="Pengecekan dilakukan"
                        fill={COLORS.onTime}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="missedSlots"
                        name="Pengecekan terlewat"
                        fill={COLORS.missed}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tabel Ringkasan per Pekerja */}
          <Card className="border-kaktus-border bg-kaktus-surface">
            <CardHeader>
              <CardTitle className="text-base text-kaktus-text">
                Ringkasan kedisiplinan &amp; kelengkapan laporan per pekerja
              </CardTitle>
              <CardDescription className="text-xs text-kaktus-muted">
                Catatan: Izin dan tidak hadir diambil dari status shift. Cek di
                ruangan yang salah menunjukkan laporan yang dikirim bukan di
                ruangan tugas shift tersebut.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-kaktus-border text-kaktus-muted">
                      <th className="py-2.5 pr-3 font-medium">Nama Pekerja</th>
                      <th className="px-3 py-2.5 text-right font-medium">
                        Hadir
                      </th>
                      <th className="px-3 py-2.5 text-right font-medium">
                        Izin
                      </th>
                      <th className="px-3 py-2.5 text-right font-medium">
                        Tidak hadir
                      </th>
                      <th className="px-3 py-2.5 text-right font-medium">
                        Pengecekan dilakukan
                      </th>
                      <th className="px-3 py-2.5 text-right font-medium">
                        Rata-rata telat
                      </th>
                      <th className="px-3 py-2.5 text-right font-medium">
                        Laporan tidak lengkap
                      </th>
                      <th className="py-2.5 pl-3 text-right font-medium">
                        Cek di ruangan yang salah
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-kaktus-border/60">
                    {summary.workers.map((w) => (
                      <tr
                        key={w.workerId}
                        className="hover:bg-kaktus-surface-2/40"
                      >
                        <td className="py-3 pr-3 font-semibold text-kaktus-text">
                          {w.workerName}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {w.completedShifts}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-kaktus-muted">
                          {w.excusedShifts}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          <span
                            className={
                              w.absentShifts > 0
                                ? "font-semibold text-[#f87171]"
                                : "text-kaktus-muted"
                            }
                          >
                            {w.absentShifts}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {w.completedSlots} dari {w.expectedSlots} (
                          {w.coveragePct}
                          %)
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {w.avgLateMinutes > 0
                            ? `${w.avgLateMinutes} menit`
                            : "0 menit"}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          <span
                            className={
                              w.incompleteReports > 0
                                ? "font-semibold text-[#fbbf24]"
                                : "text-kaktus-muted"
                            }
                          >
                            {w.incompleteReports}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right tabular-nums">
                          <span
                            className={
                              w.wrongRoomReports > 0
                                ? "font-semibold text-[#fbbf24]"
                                : "text-kaktus-muted"
                            }
                          >
                            {w.wrongRoomReports}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
