"use client";

import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { BookingPatternsData } from "@/features/admin/queries/admin-queries";

const STATUS_COLORS: Record<string, string> = {
  HOLD: "#e9bd68",
  CONFIRMED: "#1f9d55",
  COMPLETED: "#6ed7c6",
  CANCELLED: "#f5a29a",
  EXPIRED: "#737373",
};

const TOOLTIP_STYLE = {
  backgroundColor: "#141414",
  borderColor: "#2a2a2a",
  borderRadius: "10px",
  color: "#f2f2ef",
  fontSize: "12px",
};

export function BookingPatternsCharts({ data }: { data: BookingPatternsData }) {
  const nonZeroStatuses = data.statusDistribution.filter((s) => s.count > 0);
  const cancelExpireTotal =
    Math.round((data.cancelRate + data.expireRate) * 10) / 10;

  return (
    <section className="space-y-6">
      <div>
        <h2 className="font-serif text-xl font-semibold text-kaktus-text">
          Pola Reservasi Ruangan
        </h2>
        <p className="mt-1 text-xs text-kaktus-muted">
          Data langsung dari PostgreSQL (zona waktu WIB) untuk memantau jam
          ramai, durasi sewa, dan tingkat penyelesaian reservasi.
        </p>
      </div>

      {data.totalBookings === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-kaktus-muted">
            Belum ada data reservasi pada rentang waktu ini. Coba pilih rentang{" "}
            <Link
              href="/admin/analytics?tab=booking&range=0"
              className="font-semibold text-kaktus-green underline"
            >
              Semua
            </Link>
            .
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-5">
                <p className="text-xs text-kaktus-muted">
                  Total & Booking Aktif
                </p>
                <p className="mt-2 font-sans text-2xl font-semibold tabular-nums text-kaktus-text">
                  {data.totalBookings}
                </p>
                <p className="mt-1 text-xs text-kaktus-muted">
                  {data.activeBookings} reservasi aktif / selesai
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs text-kaktus-muted">Jam & Hari Tersibuk</p>
                <p className="mt-2 font-sans text-2xl font-semibold tabular-nums text-kaktus-text">
                  {data.peakHourLabel}
                </p>
                <p className="mt-1 text-xs text-kaktus-muted">
                  Hari paling ramai: {data.peakDayLabel}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs text-kaktus-muted">Rata-rata Durasi</p>
                <p className="mt-2 font-sans text-2xl font-semibold tabular-nums text-kaktus-text">
                  {data.avgDurationHours} jam
                </p>
                <p className="mt-1 text-xs text-kaktus-muted">
                  Lama sewa per reservasi
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs text-kaktus-muted">
                  Rasio Batal & Hangus
                </p>
                <p className="mt-2 font-sans text-2xl font-semibold tabular-nums text-kaktus-text">
                  {cancelExpireTotal}%
                </p>
                <p className="mt-1 text-xs text-kaktus-muted">
                  Dibatalkan {data.cancelRate}% · Kedaluwarsa {data.expireRate}%
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Insight Otomatis</CardTitle>
              <CardDescription>
                Rekomendasi praktis berdasarkan pola jam sepi dan jam sibuk
                reservasi.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 p-4">
                <p className="text-xs font-medium text-kaktus-green">
                  Peluang Promo · Jam Sepi ({data.quietHourLabel})
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-kaktus-text">
                  Permintaan paling rendah tercatat di sekitar{" "}
                  <span className="font-semibold">{data.quietHourLabel}</span>.
                  Cocok untuk promo tarif khusus atau paket bundling minuman
                  agar okupansi ruangan lebih merata.
                </p>
              </div>
              <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 p-4">
                <p className="text-xs font-medium text-kaktus-amber">
                  Persiapan Staf · Jam Sibuk ({data.peakHourLabel})
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-kaktus-text">
                  Lonjakan pemesanan terjadi pada{" "}
                  <span className="font-semibold">{data.peakHourLabel}</span>,
                  terutama di hari{" "}
                  <span className="font-semibold">{data.peakDayLabel}</span>.
                  Pastikan pengecekan ruangan dan kesiapan staf selesai 30 menit
                  sebelumnya.
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Kapan tamu paling ramai memesan?</CardTitle>
                <CardDescription>
                  Perbandingan jam mulai antara hari kerja dan akhir pekan (WIB)
                </CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.hourlyPattern}>
                    <CartesianGrid stroke="#2a2a2a" strokeDasharray="3 3" />
                    <XAxis dataKey="hour" stroke="#a0a09c" fontSize={11} />
                    <YAxis
                      stroke="#a0a09c"
                      fontSize={11}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="weekday"
                      name="Hari Kerja"
                      stackId="a"
                      fill="#3a3a38"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="weekend"
                      name="Akhir Pekan"
                      stackId="a"
                      fill="#1f9d55"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Hari apa yang paling diminati?</CardTitle>
                <CardDescription>
                  Semua reservasi dibanding reservasi yang aktif atau selesai
                </CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weekdayPattern}>
                    <CartesianGrid stroke="#2a2a2a" strokeDasharray="3 3" />
                    <XAxis dataKey="day" stroke="#a0a09c" fontSize={11} />
                    <YAxis
                      stroke="#a0a09c"
                      fontSize={11}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="total"
                      name="Total"
                      fill="#3a3a38"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="active"
                      name="Aktif / Selesai"
                      fill="#1f9d55"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  Berapa lama tamu menyewa dan paket apa yang dipilih?
                </CardTitle>
                <CardDescription>
                  Sebaran durasi sewa berdasarkan jenis paket reservasi
                </CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.durationByPackage}>
                    <CartesianGrid stroke="#2a2a2a" strokeDasharray="3 3" />
                    <XAxis dataKey="duration" stroke="#a0a09c" fontSize={11} />
                    <YAxis
                      stroke="#a0a09c"
                      fontSize={11}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="VENUE_ONLY"
                      name="Sewa Ruangan Saja"
                      stackId="pkg"
                      fill="#1f9d55"
                    />
                    <Bar
                      dataKey="FNB_INCLUSIVE"
                      name="Termasuk F&B"
                      stackId="pkg"
                      fill="#79db8d"
                    />
                    <Bar
                      dataKey="MEETING_PLUS"
                      name="Paket Meeting Plus"
                      stackId="pkg"
                      fill="#6ed7c6"
                    />
                    <Bar
                      dataKey="CUSTOM"
                      name="Tanpa Paket"
                      stackId="pkg"
                      fill="#a0a09c"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Ruangan mana yang paling sering dipesan?</CardTitle>
                <CardDescription>
                  Urutan ruangan berdasarkan total reservasi dan status aktif
                </CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.topRooms} layout="vertical">
                    <CartesianGrid stroke="#2a2a2a" strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      stroke="#a0a09c"
                      fontSize={11}
                      allowDecimals={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      stroke="#a0a09c"
                      fontSize={11}
                      width={120}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="total"
                      name="Total"
                      fill="#3a3a38"
                      radius={[0, 4, 4, 0]}
                    />
                    <Bar
                      dataKey="active"
                      name="Aktif / Selesai"
                      fill="#79db8d"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Bagaimana status reservasi berakhir?</CardTitle>
                <CardDescription>
                  Proporsi 5 status reservasi: Menunggu Bayar, Terkonfirmasi,
                  Selesai, Dibatalkan, dan Kedaluwarsa
                </CardDescription>
              </CardHeader>
              <CardContent className="grid items-center gap-6 md:grid-cols-2">
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={nonZeroStatuses}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={88}
                        paddingAngle={2}
                      >
                        {nonZeroStatuses.map((entry) => (
                          <Cell
                            key={entry.status}
                            fill={STATUS_COLORS[entry.status] ?? "#1f9d55"}
                          />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2.5">
                  {data.statusDistribution.map((item) => (
                    <div
                      key={item.status}
                      className="flex items-center justify-between rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 px-3.5 py-2 text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              STATUS_COLORS[item.status] ?? "#1f9d55",
                          }}
                        />
                        <span className="font-medium text-kaktus-text">
                          {item.label}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-semibold text-kaktus-text">
                          {item.count}
                        </span>
                        <span className="ml-2 text-xs text-kaktus-muted">
                          ({item.percentage}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </section>
  );
}
