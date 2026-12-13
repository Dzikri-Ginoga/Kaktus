import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Clock3,
  Users,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatRupiah } from "@/lib/money";
import { formatJakartaDate, formatJakartaTime } from "@/lib/time";
import { getAdminDashboardData } from "@/features/admin/queries/admin-queries";
import { BookingQuickAction } from "@/features/admin/components/BookingQuickAction";

export default async function AdminDashboardPage() {
  const data = await getAdminDashboardData();
  const metrics = [
    {
      label: "Reservasi hari ini",
      value: data.todayBookings,
      hint: `${data.activeBookings} aktif`,
      icon: CalendarDays,
    },
    {
      label: "Okupansi ruangan",
      value: `${data.occupancy}%`,
      hint: `${data.rooms.length} ruangan tersedia untuk reservasi`,
      icon: Wallet,
    },
    {
      label: "Member aktif",
      value: data.activeMembers,
      hint: "akun aktif",
      icon: Users,
    },
    {
      label: "Shift hari ini",
      value: data.shifts,
      hint: "penugasan worker",
      icon: Clock3,
    },
  ];

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold">
            Ringkasan operasional
          </h1>
          <p className="mt-1 text-sm text-kaktus-muted">
            {formatJakartaDate(new Date())} · Pemantauan reservasi dan ruang
          </p>
        </div>
        <Link
          href="/admin/reservasi"
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-kaktus-green-solid px-4 text-sm font-semibold text-kaktus-green-ink transition-colors hover:bg-kaktus-green-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-kaktus-bg"
        >
          Kelola reservasi
          <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ label, value, hint, icon: Icon }) => (
          <Card key={label}>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs text-kaktus-muted">{label}</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {value}
                </p>
                <p className="mt-1 text-xs text-kaktus-muted">{hint}</p>
              </div>
              <Icon
                className="h-5 w-5 shrink-0 text-kaktus-muted"
                aria-hidden="true"
              />
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Denah status hari ini</CardTitle>
              <p className="text-xs text-kaktus-muted">
                Status berdasarkan reservasi aktif
              </p>
            </div>
            <Link
              href="/admin/denah"
              className="rounded-sm text-xs font-semibold text-kaktus-green hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Buka denah
            </Link>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.rooms.map((room) => {
              const active = room.bookingRooms[0];
              return (
                <div
                  key={room.id}
                  className="rounded-sm border border-kaktus-border bg-kaktus-surface-alt p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{room.name}</p>
                      <p className="mt-1 text-xs text-kaktus-muted">
                        Kapasitas {room.capacity} orang · {room.areaFloor}
                      </p>
                    </div>
                    <StatusBadge
                      status={active?.booking.status ?? "COMPLETED"}
                      label={
                        active
                          ? active.booking.status === "HOLD"
                            ? "Menunggu pembayaran"
                            : "Terisi"
                          : "Tersedia"
                      }
                    />
                  </div>
                  {active && (
                    <p className="mt-3 truncate text-xs text-kaktus-muted">
                      {active.booking.guestName}
                    </p>
                  )}
                </div>
              );
            })}
            {!data.rooms.length && (
              <p className="text-sm text-kaktus-muted">
                Belum ada ruangan aktif.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Perlu ditindaklanjuti</CardTitle>
            <p className="text-xs text-kaktus-muted">
              Alert operasional prioritas
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.urgentHolds.map((booking) => (
              <Link
                key={booking.id}
                href={`/admin/reservasi/${booking.id}`}
                className="flex gap-3 rounded-sm border border-kaktus-amber/20 bg-kaktus-amber-dark/30 p-3 transition-colors hover:border-kaktus-amber/50 hover:bg-kaktus-amber-dark/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-kaktus-amber" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-kaktus-text">
                    HOLD {booking.code} hampir habis
                  </p>
                  <p className="truncate text-xs text-kaktus-muted">
                    {booking.guestName} · sampai{" "}
                    {booking.holdExpiresAt
                      ? formatJakartaTime(booking.holdExpiresAt)
                      : "—"}
                  </p>
                </div>
                <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-kaktus-amber" />
              </Link>
            ))}
            {data.overdueReports > 0 && (
              <div className="flex gap-3 rounded-sm border border-kaktus-danger/20 bg-kaktus-danger-dark/30 p-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-kaktus-danger" />
                <div>
                  <p className="text-sm font-medium">
                    {data.overdueReports} laporan monitoring belum diverifikasi
                  </p>
                  <Link
                    href="/admin/monitoring"
                    className="rounded-sm text-xs text-kaktus-green hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Periksa laporan
                  </Link>
                </div>
              </div>
            )}
            {!data.urgentHolds.length && !data.overdueReports && (
              <p className="rounded-sm border border-kaktus-border p-4 text-sm text-kaktus-muted">
                Tidak ada alert saat ini.
              </p>
            )}
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Reservasi terbaru</CardTitle>
            <p className="text-xs text-kaktus-muted">
              Aktivitas booking masuk terakhir
            </p>
          </div>
          <Link
            href="/admin/reservasi"
            className="rounded-sm text-xs font-semibold text-kaktus-green hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Lihat semua
          </Link>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-kaktus-border text-xs text-kaktus-muted">
              <tr>
                <th className="pb-3 font-medium">Booking</th>
                <th className="pb-3 font-medium">Tamu / Ruangan</th>
                <th className="pb-3 font-medium">Jadwal</th>
                <th className="pb-3 text-right font-medium">Total</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kaktus-border">
              {data.recentBookings.map((booking) => (
                <tr
                  key={booking.id}
                  className="transition-colors hover:bg-kaktus-surface-hover/50"
                >
                  <td className="py-3">
                    <Link
                      href={`/admin/reservasi/${booking.id}`}
                      className="rounded-sm font-mono font-semibold text-kaktus-text hover:text-kaktus-green hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {booking.code}
                    </Link>
                    <p className="text-xs text-kaktus-muted">
                      {formatJakartaDate(booking.createdAt)}
                    </p>
                  </td>
                  <td className="py-3">
                    <p>{booking.guestName}</p>
                    <p className="text-xs text-kaktus-muted">
                      {booking.rooms.map((item) => item.room.name).join(", ") ||
                        "—"}
                    </p>
                  </td>
                  <td className="py-3 text-xs">
                    <p className="text-kaktus-text">
                      {formatJakartaDate(booking.startsAt)}
                    </p>
                    <p className="text-kaktus-muted tabular-nums">
                      {formatJakartaTime(booking.startsAt)} –{" "}
                      {formatJakartaTime(booking.endsAt)}
                    </p>
                  </td>
                  <td className="py-3 text-right tabular-nums">
                    {formatRupiah(booking.total)}
                  </td>
                  <td className="py-3">
                    <div className="flex flex-col items-start gap-1">
                      <StatusBadge status={booking.status} />
                      {booking.status === "HOLD" && booking.hasPaid && (
                        <span className="rounded-sm border border-kaktus-amber/40 bg-kaktus-amber-dark px-2 py-0.5 text-xs font-medium text-kaktus-amber">
                          Ada pembayaran · Konfirmasi/Refund
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 text-right">
                    <BookingQuickAction
                      bookingId={booking.id}
                      status={booking.status}
                      hasPaid={booking.hasPaid}
                    />
                  </td>
                </tr>
              ))}
              {!data.recentBookings.length && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-kaktus-muted"
                  >
                    Belum ada reservasi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
