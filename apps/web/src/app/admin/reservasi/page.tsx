import Link from "next/link";
import { BookingStatus } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PaginationNav } from "@/components/shared/PaginationNav";
import { BookingQuickAction } from "@/features/admin/components/BookingQuickAction";
import { ManualBookingForm } from "@/features/admin/components/ManualBookingForm";
import {
  getAdminBookings,
  getAdminResources,
} from "@/features/admin/queries/admin-queries";
import { formatBookingSlotRange } from "@/lib/time";
import { formatRupiah } from "@/lib/money";

const STATUSES = Object.values(BookingStatus);

const BOOKING_STATUS_OPTIONS: Record<BookingStatus, string> = {
  HOLD: "Menunggu pembayaran",
  CONFIRMED: "Terkonfirmasi",
  COMPLETED: "Selesai",
  EXPIRED: "Kedaluwarsa",
  CANCELLED: "Dibatalkan",
};

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    from?: string;
    to?: string;
    code?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const status = STATUSES.includes(params.status as BookingStatus)
    ? (params.status as BookingStatus)
    : undefined;
  const [{ rooms, addons, fnbPackages, menuItems }, bookingsResult] =
    await Promise.all([
      getAdminResources(),
      getAdminBookings(status, params.from, params.to, params.code, page),
    ]);
  const bookings = bookingsResult.items;
  const bookableRooms = rooms.filter((r) => r.isActive && r.isBookable);

  return (
    <div className="space-y-7">
      <header>
        <h1 className="font-serif text-3xl font-semibold">
          Manajemen reservasi
        </h1>
        <p className="mt-1 text-sm text-kaktus-muted">
          Konfirmasi pembayaran, pembatalan, dan booking offline.
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>Booking offline manual</CardTitle>
          <p className="text-xs text-kaktus-muted">
            Booking dibuat langsung CONFIRMED dan pembayaran tercatat lunas.
          </p>
        </CardHeader>
        <CardContent>
          <ManualBookingForm
            rooms={bookableRooms.map(
              ({ id, slug, name, hourlyRate, capacity, maxGuestCount }) => ({
                id,
                slug,
                name,
                hourlyRate,
                capacity: maxGuestCount ?? capacity,
              }),
            )}
            addons={addons
              .filter((a) => a.isActive)
              .map(({ id, name, price }) => ({ id, name, price }))}
            fnbPackages={fnbPackages.map(
              ({ id, name, pricePerPerson, description }) => ({
                id,
                name,
                pricePerPerson,
                description,
              }),
            )}
            menuItems={menuItems}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Daftar reservasi</CardTitle>
          <p className="text-xs text-kaktus-muted">
            Diurutkan dari waktu pemesanan terbaru.
          </p>
          <form className="mt-3 flex flex-wrap gap-2">
            <input
              name="code"
              type="text"
              defaultValue={params.code ?? ""}
              placeholder="Cari ID reservasi"
              className="h-10 min-w-[210px] rounded-sm border border-kaktus-border bg-kaktus-surface-alt px-3 text-xs text-kaktus-text placeholder:text-kaktus-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <select
              name="status"
              defaultValue={status ?? ""}
              className="h-10 rounded-sm border border-kaktus-border bg-kaktus-surface-alt px-3 text-xs text-kaktus-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Semua status</option>
              {STATUSES.map((item) => (
                <option key={item} value={item}>
                  {BOOKING_STATUS_OPTIONS[item] ?? item}
                </option>
              ))}
            </select>
            <input
              name="from"
              type="date"
              defaultValue={params.from}
              className="h-10 rounded-sm border border-kaktus-border bg-kaktus-surface-alt px-3 text-xs text-kaktus-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <input
              name="to"
              type="date"
              defaultValue={params.to}
              className="h-10 rounded-sm border border-kaktus-border bg-kaktus-surface-alt px-3 text-xs text-kaktus-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button className="h-10 rounded-sm bg-kaktus-surface-hover px-4 text-xs font-semibold text-kaktus-text transition-colors hover:bg-kaktus-surface-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Filter
            </button>
          </form>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="border-b border-kaktus-border text-xs text-kaktus-muted">
              <tr>
                <th className="pb-3 font-medium">Kode / Invoice</th>
                <th className="pb-3 font-medium">Pemesan</th>
                <th className="pb-3 font-medium">Ruangan</th>
                <th className="pb-3 font-medium">Jadwal</th>
                <th className="pb-3 text-right font-medium">Total</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kaktus-border">
              {bookings.map((booking) => {
                const payment = booking.payments[0];
                return (
                  <tr
                    key={booking.id}
                    className="transition-colors hover:bg-kaktus-surface-hover/50"
                  >
                    <td className="py-3">
                      <Link
                        href={`/admin/reservasi/${booking.id}`}
                        className="rounded-sm font-mono font-semibold hover:text-kaktus-green hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {booking.code}
                      </Link>
                      <p className="text-xs text-kaktus-muted">
                        {payment?.invoiceNumber ?? "Belum ada invoice"}
                      </p>
                    </td>
                    <td className="py-3">
                      <p>{booking.guestName}</p>
                      <p className="text-xs text-kaktus-muted">
                        {booking.guestPhone}
                      </p>
                    </td>
                    <td className="py-3 text-xs">
                      {booking.rooms.map((r) => r.room.name).join(", ")}
                    </td>
                    <td className="py-3 text-xs tabular-nums text-kaktus-muted">
                      {formatBookingSlotRange(booking.startsAt, booking.endsAt)}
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
                        invoiceNumber={payment?.invoiceNumber}
                        hasPaid={booking.hasPaid}
                      />
                    </td>
                  </tr>
                );
              })}
              {!bookings.length && (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-kaktus-muted"
                  >
                    Tidak ada reservasi sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <PaginationNav
            page={bookingsResult.page}
            totalPages={bookingsResult.totalPages}
            totalItems={bookingsResult.totalCount}
            makeHref={(p) => {
              const q = new URLSearchParams();
              if (status) q.set("status", status);
              if (params.from) q.set("from", params.from);
              if (params.to) q.set("to", params.to);
              if (params.code) q.set("code", params.code);
              q.set("page", String(p));
              return `/admin/reservasi?${q.toString()}`;
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
