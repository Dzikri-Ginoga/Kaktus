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
import { formatRupiah } from "@/lib/money";
import type { FnbPatternsData } from "@/features/admin/queries/admin-queries";

const PAYMENT_COLORS: Record<string, string> = {
  QRIS: "#1f9d55",
  CASH: "#79db8d",
  DEBIT: "#3b82f6",
  TRANSFER: "#f9a825",
  LAINNYA: "#737373",
};

const TOOLTIP_STYLE = {
  backgroundColor: "#141414",
  borderColor: "#2a2a2a",
  borderRadius: "10px",
  color: "#f2f2ef",
  fontSize: "12px",
};

function formatCompactRupiah(value: number): string {
  if (value >= 1_000_000) {
    return `Rp ${(value / 1_000_000).toFixed(1)} jt`;
  }
  if (value >= 1_000) {
    return `Rp ${Math.round(value / 1_000)} rb`;
  }
  return `Rp ${value}`;
}

export function FnbPatternsCharts({ data }: { data: FnbPatternsData }) {
  const excludedCount = data.rawTotalSales - data.cleanSales;
  const topVolumeGroup = [...data.menuGroups].sort(
    (a, b) => b.itemQty - a.itemQty,
  )[0];
  const topRevenueGroup = [...data.menuGroups].sort(
    (a, b) => b.revenue - a.revenue,
  )[0];
  const topBundle = data.topGroupBundles[0];

  const updatedWib = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(data.generatedAt));

  return (
    <section className="space-y-6">
      <div>
        <h2 className="font-serif text-xl font-semibold text-kaktus-text">
          Pola Transaksi Kasir &amp; F&amp;B
        </h2>
        <p className="mt-1 text-xs text-kaktus-muted">
          Diperbarui tiap jam (terakhir {updatedWib} WIB) · Menampilkan{" "}
          {data.cleanSales.toLocaleString("id-ID")} transaksi normal
          {excludedCount > 0
            ? ` (${excludedCount} transaksi di luar jam buka atau qty ≥ 10 dikecualikan agar rata-rata tetap akurat)`
            : ""}
          .
        </p>
      </div>

      {data.cleanSales === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-kaktus-muted">
            Belum ada transaksi F&amp;B pada rentang waktu ini. Coba pilih
            rentang{" "}
            <Link
              href="/admin/analytics?tab=fnb&range=0"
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
                  Rata-rata Transaksi / Hari
                </p>
                <p className="mt-2 font-serif text-2xl font-semibold text-kaktus-text">
                  {data.avgTransactionsPerDay}
                </p>
                <p className="mt-1 text-xs text-kaktus-muted">
                  {data.cleanSales.toLocaleString("id-ID")} struk dalam{" "}
                  {data.activeDays} hari aktif
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs text-kaktus-muted">
                  Median &amp; Rata-rata Belanja
                </p>
                <p className="mt-2 font-serif text-2xl font-semibold text-kaktus-text">
                  {formatRupiah(data.medianOrderValue)}
                </p>
                <p className="mt-1 text-xs text-kaktus-muted">
                  Rata-rata {formatRupiah(data.avgOrderValue)} per struk
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs text-kaktus-muted">Member vs Tamu</p>
                <p className="mt-2 font-serif text-2xl font-semibold text-kaktus-text">
                  {data.memberSharePct}% Member
                </p>
                <p className="mt-1 text-xs text-kaktus-muted">
                  {data.memberSales.toLocaleString("id-ID")} member ·{" "}
                  {data.guestSales.toLocaleString("id-ID")} tamu
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs text-kaktus-muted">Jam Sibuk Kasir</p>
                <p className="mt-2 font-serif text-2xl font-semibold text-kaktus-text">
                  {data.peakHourLabel}
                </p>
                <p className="mt-1 text-xs text-kaktus-muted">
                  {data.peakHourCount.toLocaleString("id-ID")} transaksi pada
                  jam puncak
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Ringkasan Operasional</CardTitle>
              <CardDescription>
                Sorotan performa kelompok menu, jam ramai kasir, dan peluang
                paket hemat.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 p-4">
                <p className="text-xs font-medium text-kaktus-green">
                  Volume vs Kontribusi Pendapatan
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-kaktus-text">
                  <span className="font-semibold">
                    {topVolumeGroup?.group ?? "-"}
                  </span>{" "}
                  paling banyak dipesan ({topVolumeGroup?.qtySharePct ?? 0}%
                  total item), sedangkan{" "}
                  <span className="font-semibold">
                    {topRevenueGroup?.group ?? "-"}
                  </span>{" "}
                  menyumbang pendapatan terbesar (
                  {topRevenueGroup?.revenueSharePct ?? 0}% omzet F&amp;B).
                </p>
              </div>
              <div className="rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 p-4">
                <p className="text-xs font-medium text-kaktus-amber">
                  Peluang Bundling &amp; Jam Ramai
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-kaktus-text">
                  {topBundle ? (
                    <>
                      Kombinasi{" "}
                      <span className="font-semibold">{topBundle.pair}</span>{" "}
                      muncul di {topBundle.sharePct}% struk.
                    </>
                  ) : (
                    "Belum ada kombinasi dominan."
                  )}{" "}
                  Kasir paling padat pukul{" "}
                  <span className="font-semibold">{data.peakHourLabel}</span>{" "}
                  dan paling lengang pukul{" "}
                  <span className="font-semibold">{data.quietHourLabel}</span>.
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>
                  Kelompok menu mana yang paling laris vs paling menguntungkan?
                </CardTitle>
                <CardDescription>
                  Perbandingan jumlah item terjual dan total pendapatan per
                  kelompok menu
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-6 lg:grid-cols-3">
                <div className="h-72 lg:col-span-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.menuGroups}>
                      <CartesianGrid stroke="#2a2a2a" strokeDasharray="3 3" />
                      <XAxis dataKey="group" stroke="#a0a09c" fontSize={11} />
                      <YAxis
                        yAxisId="qty"
                        stroke="#a0a09c"
                        fontSize={11}
                        allowDecimals={false}
                      />
                      <YAxis
                        yAxisId="rev"
                        orientation="right"
                        stroke="#a0a09c"
                        fontSize={11}
                        tickFormatter={formatCompactRupiah}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(value, name) => {
                          if (name === "Pendapatan") {
                            return [formatRupiah(Number(value)), name];
                          }
                          return [
                            `${Number(value).toLocaleString("id-ID")} item`,
                            name,
                          ];
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar
                        yAxisId="qty"
                        dataKey="itemQty"
                        name="Item Terjual"
                        fill="#79db8d"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        yAxisId="rev"
                        dataKey="revenue"
                        name="Pendapatan"
                        fill="#1f9d55"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2.5">
                  {data.menuGroups.map((item) => (
                    <div
                      key={item.group}
                      className="rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-kaktus-text">
                          {item.group}
                        </span>
                        <span className="font-semibold text-kaktus-text">
                          {formatRupiah(item.revenue)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-kaktus-muted">
                        <span>
                          {item.itemQty.toLocaleString("id-ID")} item (
                          {item.qtySharePct}%)
                        </span>
                        <span>{item.revenueSharePct}% omzet</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Jam berapa kasir paling ramai melayani?</CardTitle>
                <CardDescription>
                  Sebaran transaksi normal per jam (06:00–23:00 WIB)
                </CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.hourlyTraffic}>
                    <CartesianGrid stroke="#2a2a2a" strokeDasharray="3 3" />
                    <XAxis dataKey="hour" stroke="#a0a09c" fontSize={11} />
                    <YAxis
                      stroke="#a0a09c"
                      fontSize={11}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(value) => [
                        `${Number(value).toLocaleString("id-ID")} transaksi`,
                        "Jumlah",
                      ]}
                    />
                    <Bar
                      dataKey="transactions"
                      name="Transaksi"
                      fill="#1f9d55"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Bagaimana tamu paling sering membayar?</CardTitle>
                <CardDescription>
                  Proporsi metode pembayaran setelah normalisasi data kasir
                </CardDescription>
              </CardHeader>
              <CardContent className="grid items-center gap-4 md:grid-cols-2">
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.paymentMethods}
                        dataKey="count"
                        nameKey="method"
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={76}
                        paddingAngle={2}
                      >
                        {data.paymentMethods.map((entry) => (
                          <Cell
                            key={entry.method}
                            fill={PAYMENT_COLORS[entry.method] ?? "#1f9d55"}
                          />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {data.paymentMethods.map((item) => (
                    <div
                      key={item.method}
                      className="flex items-center justify-between rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              PAYMENT_COLORS[item.method] ?? "#1f9d55",
                          }}
                        />
                        <span className="font-medium text-kaktus-text">
                          {item.method}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-semibold text-kaktus-text">
                          {item.count.toLocaleString("id-ID")}
                        </span>
                        <span className="ml-1.5 text-kaktus-muted">
                          ({item.percentage}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Menu apa yang sering dibeli bersamaan?</CardTitle>
                <CardDescription>
                  Peluang paket bundling dari kombinasi kelompok menu dan item
                  yang paling sering muncul dalam satu struk
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-6 md:grid-cols-2">
                <div className="space-y-2.5">
                  <p className="text-xs font-medium uppercase tracking-wide text-kaktus-muted">
                    Pasangan Kelompok Menu
                  </p>
                  {data.topGroupBundles.length === 0 ? (
                    <p className="text-sm text-kaktus-muted">
                      Belum cukup transaksi multi-item untuk dianalisis.
                    </p>
                  ) : (
                    data.topGroupBundles.map((bundle) => (
                      <div
                        key={bundle.pair}
                        className="flex items-center justify-between rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-kaktus-text">
                            {bundle.pair}
                          </p>
                          <p className="text-xs text-kaktus-muted">
                            Dibeli bersama di{" "}
                            {bundle.coCount.toLocaleString("id-ID")} struk (
                            {bundle.sharePct}%)
                          </p>
                        </div>
                        <span
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                            bundle.strength === "Kuat"
                              ? "bg-kaktus-green-dark text-kaktus-green"
                              : "bg-kaktus-surface-alt text-kaktus-muted"
                          }`}
                        >
                          Peluang {bundle.strength}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-medium uppercase tracking-wide text-kaktus-muted">
                    Pasangan Menu Spesifik Teratas
                  </p>
                  {data.topItemBundles.length === 0 ? (
                    <p className="text-sm text-kaktus-muted">
                      Belum cukup pasangan menu berulang pada rentang ini.
                    </p>
                  ) : (
                    data.topItemBundles.map((bundle) => (
                      <div
                        key={bundle.pair}
                        className="flex items-center justify-between rounded-xl border border-kaktus-border bg-kaktus-surface-hover/40 px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-kaktus-text">
                            {bundle.pair}
                          </p>
                          <p className="text-xs text-kaktus-muted">
                            Muncul bersamaan di{" "}
                            {bundle.coCount.toLocaleString("id-ID")} transaksi
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-kaktus-text">
                          {bundle.sharePct}%
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </section>
  );
}
