import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Search, Star } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { RoomImageGallery } from "@/components/shared/RoomImageGallery";
import { PaginationNav } from "@/components/shared/PaginationNav";
import { formatJakartaDate, formatJakartaTime } from "@/lib/time";
import { formatRupiah } from "@/lib/money";
import {
  getAdminAnalytics,
  getAdminBookingPatterns,
  getAdminFnbPatterns,
  getWorkerPerformanceSnapshot,
  getAdminMembers,
  getAdminMonitoringReports,
  getAdminResources,
  getAdminReviews,
  getAdminRoomData,
  getAdminSettings,
  getAdminShiftCountsByDate,
  getAdminShiftResources,
  getAdminShifts,
  getAdminTransactions,
  getAdminWorkers,
  getWorkerFeatureSettings,
} from "@/features/admin/queries/admin-queries";
import { getCurrentWibPeriod } from "@/features/admin/services/worker-performance-cron";
import {
  ReviewModerationAction,
  MonitoringVerifyAction,
  SettingForm,
} from "@/features/admin/components/AdminActions";
import { AnalyticsSummaryCard } from "@/features/admin/components/AnalyticsSummaryCard";
import { ShiftCalendar } from "@/features/admin/components/ShiftCalendar";
import { ShiftDeleteAction } from "@/features/admin/components/ShiftDeleteAction";
import { ShiftEditButton } from "@/features/admin/components/ShiftEditButton";
import { RoomAndAddonCrudPanel } from "@/features/admin/components/RoomAndAddonCrudPanel";
import { BookingPatternsCharts } from "@/features/admin/components/BookingPatternsCharts";
import { FnbPatternsCharts } from "@/features/admin/components/FnbPatternsCharts";
import { WorkerPerformanceDashboard } from "@/features/admin/components/WorkerPerformanceDashboard";
import { MonitoringMonthPicker } from "@/features/admin/components/MonitoringMonthPicker";
import { WorkerManagementPanel } from "@/features/admin/components/WorkerManagementPanel";

type AnalyticsTab = "booking" | "fnb" | "worker";
type RecordPageProps = {
  section: string;
  page?: number;
  analyticsRangeDays?: number;
  analyticsTab?: AnalyticsTab;
  analyticsMonth?: string;
  monitoringMonth?: string;
  monitoringStatus?: string;
  memberQuery?: string;
  reviewFilter?: "all" | "published" | "hidden";
};

export async function AdminRecordsPage({
  section,
  page = 1,
  analyticsRangeDays = 30,
  analyticsTab = "booking",
  analyticsMonth,
  monitoringMonth,
  monitoringStatus,
  memberQuery,
  reviewFilter = "all",
}: RecordPageProps) {
  if (section === "denah") {
    const mapRooms = await getAdminRoomData();
    return (
      <div className="space-y-6">
        <PageHeading
          title="Denah ruangan"
          subtitle="Status reservasi aktif per ruangan"
        />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {mapRooms.map((room) => (
            <Card key={room.id} className="overflow-hidden">
              {room.imageUrl && (
                <div className="relative h-36 w-full border-b border-kaktus-border">
                  <Image
                    src={encodeURI(room.imageUrl)}
                    alt={room.name}
                    fill
                    sizes="(max-width: 767px) 100vw, (max-width: 1279px) 50vw, 33vw"
                    unoptimized={!room.imageUrl.startsWith("/")}
                    className="object-cover"
                  />
                </div>
              )}
              <CardHeader className="flex-row justify-between">
                <div>
                  <CardTitle>{room.name}</CardTitle>
                  <p className="text-xs text-kaktus-muted">
                    {room.areaFloor} · {room.capacity} orang
                  </p>
                </div>
                <span
                  className={`rounded-sm px-2 py-1 text-xs font-medium ${room.bookingRooms.length ? "bg-kaktus-amber-dark text-kaktus-amber" : "bg-kaktus-green-dark text-kaktus-green"}`}
                >
                  {room.bookingRooms.length ? "Terisi" : "Tersedia"}
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-sm">{formatRupiah(room.hourlyRate)} / jam</p>
                <div className="mt-3 space-y-2">
                  {room.bookingRooms.map((slot) => (
                    <div
                      key={slot.id}
                      className="flex justify-between rounded-lg bg-kaktus-surface-alt p-3 text-xs"
                    >
                      <span>
                        {slot.booking.guestName} ·{" "}
                        {formatJakartaTime(slot.startsAt)}
                      </span>
                      <StatusBadge status={slot.booking.status} />
                    </div>
                  ))}
                  {!room.bookingRooms.length && (
                    <p className="text-xs text-kaktus-muted">
                      Tidak ada booking berjalan.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (section === "ruangan") {
    const { rooms, addons, roomConfigurations } = await getAdminResources();
    return (
      <div className="space-y-6">
        <PageHeading
          title="Ruangan & add-on"
          subtitle="Kelola tarif, kapasitas, foto, status aktif ruangan, dan add-on fasilitas"
        />
        <RoomAndAddonCrudPanel rooms={rooms} addons={addons} />

        {roomConfigurations.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Kategori &amp; Galeri Ruangan Meeting</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {roomConfigurations.map((cfg) => (
                <div
                  key={cfg.id}
                  className="rounded-xl border border-kaktus-border p-4 space-y-3"
                >
                  <div>
                    <p className="font-semibold">
                      {cfg.name.replace(" Configuration", "")}
                    </p>
                    <p className="text-xs text-kaktus-muted">
                      Kapasitas {cfg.totalCapacity} orang ·{" "}
                      {cfg.items.map((item) => item.room.name).join(" + ")}
                    </p>
                  </div>
                  {cfg.images.length > 0 ? (
                    <RoomImageGallery
                      title={cfg.name.replace(" Configuration", "")}
                      subtitle={cfg.description}
                      images={cfg.images}
                    />
                  ) : (
                    <p className="text-xs text-kaktus-muted">
                      Belum ada foto untuk kategori ini.
                    </p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  if (section === "member") {
    const membersResult = await getAdminMembers(page, undefined, memberQuery);
    const members = membersResult.items;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <PageHeading
            title="Member"
            subtitle="Ringkasan akun, poin, dan riwayat reservasi."
          />
          <form
            action="/admin/member"
            method="GET"
            className="flex w-full max-w-sm items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-kaktus-muted" />
              <Input
                name="q"
                defaultValue={memberQuery ?? ""}
                placeholder="Cari nama atau nomor HP..."
                className="h-10 pl-9 text-xs"
              />
            </div>
            <Button type="submit" size="sm">
              Cari
            </Button>
            {memberQuery && (
              <Link
                href="/admin/member"
                className="text-xs text-kaktus-muted hover:text-kaktus-text"
              >
                Reset
              </Link>
            )}
          </form>
        </div>
        <DataTable
          headers={["Nama", "Kontak", "Poin", "Booking", "Status"]}
          emptyMessage={
            memberQuery
              ? `Tidak ada member yang cocok dengan "${memberQuery}".`
              : "Belum ada data member."
          }
        >
          {members.map((m) => (
            <tr key={m.id}>
              <td className="py-3">{m.name}</td>
              <td className="py-3 text-xs text-kaktus-muted">
                {m.phone}
                <br />
                {m.email}
              </td>
              <td
                className={`py-3 font-medium ${
                  m.pointBalance < 0 ? "text-kaktus-danger" : ""
                }`}
              >
                {m.pointBalance}
              </td>
              <td className="py-3">{m._count.bookings}</td>
              <td className="py-3">{m.isActive ? "Aktif" : "Nonaktif"}</td>
            </tr>
          ))}
        </DataTable>
        <PaginationNav
          page={membersResult.page}
          totalPages={membersResult.totalPages}
          totalItems={membersResult.totalCount}
          makeHref={(p) =>
            memberQuery
              ? `/admin/member?page=${p}&q=${encodeURIComponent(memberQuery)}`
              : `/admin/member?page=${p}`
          }
        />
      </div>
    );
  }

  if (section === "worker") {
    const [workers, featureSettings] = await Promise.all([
      getAdminWorkers(),
      getWorkerFeatureSettings(),
    ]);

    return (
      <div className="space-y-6">
        <PageHeading
          title="Manajemen Worker"
          subtitle="Kelola akun staf dan pengaturan fitur portal worker."
        />
        <WorkerManagementPanel
          initialWorkers={workers.map((w) => ({
            id: w.id,
            name: w.name,
            phone: w.phone,
            email: w.email,
            isActive: w.isActive,
            createdAt: w.createdAt.toISOString(),
            shiftsCount: w._count.shifts,
            reportsCount: w._count.reports,
          }))}
          initialSettings={featureSettings}
        />
      </div>
    );
  }

  if (section === "jadwal") {
    const [shiftsResult, { workers, rooms }, shiftCountsByDate] =
      await Promise.all([
        getAdminShifts(page),
        getAdminShiftResources(),
        getAdminShiftCountsByDate(),
      ]);
    const shifts = shiftsResult.items;
    const activeWorkers = workers
      .filter((w) => w.isActive)
      .map((w) => ({ id: w.id, name: w.name }));
    const activeRooms = rooms.map((r) => ({ id: r.id, name: r.name }));

    return (
      <div className="space-y-6">
        <PageHeading
          title="Jadwal worker"
          subtitle={`${workers.length} akun worker · jadwal 30 hari ke depan`}
        />
        <Card>
          <CardContent className="p-5">
            <ShiftCalendar
              workers={activeWorkers}
              rooms={activeRooms}
              shiftCountsByDate={shiftCountsByDate}
            />
          </CardContent>
        </Card>
        <DataTable
          headers={["Worker", "Ruangan", "Shift", "Waktu", "Laporan", "Aksi"]}
        >
          {shifts.map((s) => (
            <tr key={s.id}>
              <td className="py-3">{s.worker.name}</td>
              <td className="py-3">{s.room?.name ?? "Patroli umum"}</td>
              <td className="py-3">{s.shiftName}</td>
              <td className="py-3 text-xs text-kaktus-muted">
                {formatJakartaDate(s.startsAt)} ·{" "}
                {formatJakartaTime(s.startsAt)}–{formatJakartaTime(s.endsAt)}
              </td>
              <td className="py-3">{s._count.reports}</td>
              <td className="py-3">
                <div className="flex items-center gap-1">
                  <ShiftEditButton
                    shift={{
                      id: s.id,
                      workerId: s.workerId,
                      roomId: s.roomId,
                      shiftName: s.shiftName,
                      startsAt: s.startsAt.toISOString(),
                      endsAt: s.endsAt.toISOString(),
                      notes: s.notes,
                      hasReports: s._count.reports > 0,
                    }}
                    workers={activeWorkers}
                    rooms={activeRooms}
                  />
                  <ShiftDeleteAction
                    shiftId={s.id}
                    hasReports={s._count.reports > 0}
                  />
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
        <PaginationNav
          page={shiftsResult.page}
          totalPages={shiftsResult.totalPages}
          totalItems={shiftsResult.totalCount}
          makeHref={(p) => `/admin/jadwal?page=${p}`}
        />
      </div>
    );
  }

  if (section === "monitoring") {
    const result = await getAdminMonitoringReports(
      monitoringMonth,
      monitoringStatus,
    );
    const reports = result.chains;
    const monitoringFilters = [
      { value: undefined, label: "Semua" },
      { value: "UNVERIFIED", label: "Belum Diverifikasi" },
      { value: "VERIFIED", label: "Terverifikasi" },
      { value: "VALID", label: "Valid" },
      { value: "DI_LUAR_JAM", label: "Di Luar Jam" },
      { value: "BUKAN_PETUGAS", label: "Bukan Petugas" },
      { value: "TANPA_JADWAL", label: "Tanpa Jadwal" },
      { value: "MERAGUKAN", label: "Meragukan" },
      { value: "IN_PROGRESS", label: "Sedang Diproses" },
      { value: "FINALIZED_CLEAN", label: "Selesai Bersih" },
      { value: "ESCALATED", label: "Eskalasi" },
      { value: "LEGACY_CLOSED", label: "Data Lama" },
    ] as const;

    const buildMonitoringHref = (statusValue?: string) => {
      const qs = new URLSearchParams();
      if (monitoringMonth) qs.set("month", monitoringMonth);
      if (statusValue) qs.set("status", statusValue);
      const query = qs.toString();
      return query ? `/admin/monitoring?${query}` : "/admin/monitoring";
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <PageHeading
            title="Laporan monitoring"
            subtitle={`Verifikasi checklist fasilitas dan kebersihan worker · Menampilkan ${reports.length} dari ${result.total} laporan${monitoringMonth ? ` pada ${monitoringMonth}` : ""}.`}
          />
          <MonitoringMonthPicker
            month={monitoringMonth}
            status={monitoringStatus}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {monitoringFilters.map((f) => {
            const active = (monitoringStatus ?? undefined) === f.value;
            return (
              <Link
                key={f.label}
                href={buildMonitoringHref(f.value)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "bg-kaktus-green-solid text-kaktus-green-ink font-semibold"
                    : "border border-kaktus-border bg-kaktus-surface text-kaktus-muted hover:text-kaktus-text"
                }`}
              >
                {f.label}
              </Link>
            );
          })}
        </div>
        <DataTable
          headers={[
            "Waktu",
            "Worker / Ruangan",
            "Kondisi",
            "Analisis AI",
            "Validasi",
            "Status Chain",
            "Bukti",
            "Aksi",
          ]}
          emptyMessage="Belum ada laporan monitoring untuk filter ini."
        >
          {reports.map((r) => (
            <tr key={r.id}>
              <td className="py-3 text-xs">
                {formatJakartaDate(r.createdAt)}
                <br />
                {formatJakartaTime(r.createdAt)}
              </td>
              <td className="py-3">
                {r.worker.name}
                <br />
                <span className="text-xs text-kaktus-muted">
                  {r.room?.name ?? "—"}
                </span>
              </td>
              <td className="py-3 text-xs space-y-0.5">
                <p>Bersih: {r.cleanlinessStatus}</p>
                <p>Furnitur: {r.furnitureStatus}</p>
                <p>Stopkontak: {r.outletsStatus}</p>
                <p>AC: {r.acStatus}</p>
                <p>Tanaman: {r.plantsStatus}</p>
                {r.notes && (
                  <p className="mt-1 max-w-[220px] text-xs text-kaktus-muted">
                    Catatan: {r.notes}
                  </p>
                )}
              </td>
              <td className="py-3 text-xs">
                {r.aiStatus ? (
                  <>
                    {r.aiStatus}
                    <br />
                    Skor kurang rapi:{" "}
                    {((r.aiProbMessy ?? 0) * 100).toFixed(1).replace(".", ",")}%
                  </>
                ) : (
                  <span className="text-kaktus-muted">Belum tersedia</span>
                )}
              </td>
              <td className="py-3">
                <StatusBadge status={r.validationStatus} />
                {r.validationReason && (
                  <p className="mt-1 max-w-[200px] text-[11px] leading-snug text-kaktus-muted">
                    {r.validationReason}
                  </p>
                )}
              </td>
              <td className="py-3 text-xs">
                <span
                  className={`inline-block px-2 py-1 rounded text-white font-semibold ${
                    r.chainStatus === "FINALIZED_CLEAN"
                      ? "bg-green-600"
                      : r.chainStatus === "ESCALATED"
                        ? "bg-red-600"
                        : r.chainStatus === "LEGACY_CLOSED"
                          ? "bg-gray-600"
                          : "bg-blue-600"
                  }`}
                >
                  {r.chainStatus === "IN_PROGRESS" && "Diproses"}
                  {r.chainStatus === "FINALIZED_CLEAN" && "Bersih"}
                  {r.chainStatus === "ESCALATED" && "Eskalasi"}
                  {r.chainStatus === "LEGACY_CLOSED" && "Data Lama"}
                </span>
              </td>
              <td className="py-3">
                {r.afterPhotoUrl ? (
                  <a
                    className="text-kaktus-green underline"
                    href={`/api/admin/evidence/${r.id}?field=afterPhotoUrl`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Lihat foto
                  </a>
                ) : r.photoUrl ? (
                  <a
                    className="text-kaktus-green underline"
                    href={`/api/admin/evidence/${r.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Lihat foto
                  </a>
                ) : (
                  "—"
                )}
                <p className="mt-1 text-[11px] text-kaktus-muted">
                  {r.viaManual ? "Input manual" : "Scan QR"}
                </p>
              </td>
              <td className="py-3">
                {r.verifiedAt ? (
                  <span className="text-xs text-kaktus-green">
                    Terverifikasi
                  </span>
                ) : (
                  <MonitoringVerifyAction id={r.id} />
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      </div>
    );
  }

  if (section === "transaksi") {
    const paymentsResult = await getAdminTransactions(page);
    const payments = paymentsResult.items;
    return (
      <div className="space-y-6">
        <PageHeading
          title="Transaksi"
          subtitle="Daftar pembayaran & entri pembalik reservasi."
        />
        <DataTable
          headers={[
            "Invoice",
            "Tamu",
            "Metode",
            "Tanggal",
            "Nominal",
            "Status",
          ]}
        >
          {payments.map((p) => (
            <tr key={p.id}>
              <td className="py-3 font-mono text-xs">
                <Link
                  href={`/admin/reservasi/${p.booking.id}`}
                  className="hover:text-kaktus-green hover:underline"
                >
                  {p.invoiceNumber}
                </Link>
                {p.isReversal && (
                  <span className="ml-1.5 rounded bg-kaktus-danger-dark px-1.5 py-0.5 text-[10px] text-kaktus-danger">
                    PEMBALIK
                  </span>
                )}
                {p.note && (
                  <p className="font-sans text-[11px] text-kaktus-muted">
                    {p.note}
                  </p>
                )}
              </td>
              <td className="py-3">
                {p.booking.guestName}
                <br />
                <span className="text-xs text-kaktus-muted">
                  {p.booking.guestPhone}
                </span>
              </td>
              <td className="py-3">{p.method}</td>
              <td className="py-3 text-xs">{formatJakartaDate(p.createdAt)}</td>
              <td
                className={`py-3 font-medium ${
                  p.amount < 0 ? "text-kaktus-danger" : ""
                }`}
              >
                {p.amount < 0
                  ? `-${formatRupiah(Math.abs(p.amount))}`
                  : formatRupiah(p.amount)}
              </td>
              <td className="py-3">
                <StatusBadge status={p.status} />
              </td>
            </tr>
          ))}
        </DataTable>
        <PaginationNav
          page={paymentsResult.page}
          totalPages={paymentsResult.totalPages}
          totalItems={paymentsResult.totalCount}
          makeHref={(pg) => `/admin/transaksi?page=${pg}`}
        />
      </div>
    );
  }

  if (section === "ulasan") {
    const reviews = await getAdminReviews(reviewFilter);
    const reviewTabs = [
      { value: "all", label: "Semua", href: "/admin/ulasan" },
      {
        value: "published",
        label: "Dipublikasi",
        href: "/admin/ulasan?filter=published",
      },
      {
        value: "hidden",
        label: "Disembunyikan",
        href: "/admin/ulasan?filter=hidden",
      },
    ] as const;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <PageHeading
            title="Moderasi ulasan"
            subtitle="Tinjau, publikasikan, atau hapus ulasan spam."
          />
          <div className="flex items-center gap-1.5">
            {reviewTabs.map((tab) => {
              const active = reviewFilter === tab.value;
              return (
                <Link
                  key={tab.value}
                  href={tab.href}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-kaktus-green-solid text-kaktus-green-ink font-semibold"
                      : "border border-kaktus-border bg-kaktus-surface text-kaktus-muted hover:text-kaktus-text"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </div>
        {reviews.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-kaktus-muted">
              Belum ada ulasan pada kategori ini.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {reviews.map((r) => (
              <Card key={r.id}>
                <CardContent className="flex flex-wrap items-start justify-between gap-4 p-5">
                  <div>
                    <p className="flex items-center gap-2 font-semibold">
                      <span>{r.reviewerName ?? r.user?.name ?? "Tamu"}</span>
                      <span className="inline-flex items-center gap-1 text-xs tabular-nums text-kaktus-amber">
                        <Star className="h-3.5 w-3.5 fill-kaktus-amber" />
                        {r.rating}/5
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-kaktus-muted">
                      {r.menuName ?? "Reservasi"} ·{" "}
                      {formatJakartaDate(r.createdAt)}
                    </p>
                    <p className="mt-3 text-sm">{r.comment}</p>
                  </div>
                  <ReviewModerationAction id={r.id} published={r.isPublished} />
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (section === "analytics") {
    const [a, bookingPatterns, fnbPatterns, workerPerformance] =
      await Promise.all([
        getAdminAnalytics(analyticsMonth),
        analyticsTab === "booking"
          ? getAdminBookingPatterns(analyticsRangeDays)
          : Promise.resolve(null),
        analyticsTab === "fnb"
          ? getAdminFnbPatterns(analyticsRangeDays)
          : Promise.resolve(null),
        analyticsTab === "worker"
          ? getWorkerPerformanceSnapshot(
              analyticsMonth ?? getCurrentWibPeriod(),
            )
          : Promise.resolve(null),
      ]);

    const tabs: Array<{ id: AnalyticsTab; label: string }> = [
      { id: "booking", label: "Pola Reservasi" },
      { id: "fnb", label: "Pola Transaksi F&B" },
      { id: "worker", label: "Performa Pekerja" },
    ];

    const rangeOptions = [
      { label: "7 Hari", value: 7 },
      { label: "30 Hari", value: 30 },
      { label: "90 Hari", value: 90 },
      { label: "Semua", value: 0 },
    ] as const;

    return (
      <div className="space-y-6">
        <PageHeading
          title="Analytics"
          subtitle={`Ringkasan periode ${a.periodLabel} serta pola reservasi dan transaksi kasir Kaktus.`}
        />
        <AnalyticsSummaryCard
          key={a.period}
          period={a.period}
          periodLabel={a.periodLabel}
          availableMonths={a.availableMonths}
          tab={analyticsTab}
          range={analyticsRangeDays}
          summary={a.summary}
          summaryUpdatedAtLabel={
            a.summaryUpdatedAt
              ? `${formatJakartaDate(a.summaryUpdatedAt)}, ${formatJakartaTime(a.summaryUpdatedAt)}`
              : null
          }
        />
        <div className="grid gap-4 md:grid-cols-4">
          <Metric label="Total booking" value={a.bookings} />
          <Metric label="Pembayaran lunas" value={formatRupiah(a.revenue)} />
          <Metric label="Member aktif" value={a.members} />
          <Metric label="Ruangan aktif" value={a.roomCount} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-kaktus-border pb-3">
          <nav
            aria-label="Sub-menu Analytics"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-kaktus-border bg-kaktus-surface p-1"
          >
            {tabs.map((tab) => {
              const active = analyticsTab === tab.id;
              return (
                <Link
                  key={tab.id}
                  href={`/admin/analytics?month=${a.period}&tab=${tab.id}&range=${analyticsRangeDays}`}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-kaktus-green-solid text-kaktus-green-ink"
                      : "text-kaktus-muted hover:text-kaktus-text"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>

          {analyticsTab !== "worker" && (
            <div className="flex items-center gap-1 rounded-xl border border-kaktus-border bg-kaktus-surface p-1">
              {rangeOptions.map((opt) => {
                const active = analyticsRangeDays === opt.value;
                return (
                  <Link
                    key={opt.value}
                    href={`/admin/analytics?month=${a.period}&tab=${analyticsTab}&range=${opt.value}`}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "bg-kaktus-green-solid text-kaktus-green-ink"
                        : "text-kaktus-muted hover:text-kaktus-text"
                    }`}
                  >
                    {opt.label}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {analyticsTab === "booking" && bookingPatterns && (
          <BookingPatternsCharts data={bookingPatterns} />
        )}
        {analyticsTab === "fnb" && fnbPatterns && (
          <FnbPatternsCharts data={fnbPatterns} />
        )}
        {analyticsTab === "worker" && workerPerformance && (
          <WorkerPerformanceDashboard
            snapshot={workerPerformance}
            periodLabel={a.periodLabel}
          />
        )}

        {analyticsTab === "booking" && (
          <DataTable
            headers={[
              "Kode Booking",
              "Tamu",
              "Tanggal masuk",
              "Status",
              "Nilai booking",
            ]}
            emptyMessage="Belum ada reservasi pada periode ini."
          >
            {a.recentBookings.map((b) => (
              <tr key={b.id}>
                <td className="py-3 font-mono text-xs font-semibold">
                  <Link
                    href={`/admin/reservasi/${b.id}`}
                    className="text-kaktus-green hover:underline"
                  >
                    {b.code}
                  </Link>
                </td>
                <td className="py-3">{b.guestName}</td>
                <td className="py-3">{formatJakartaDate(b.createdAt)}</td>
                <td className="py-3">
                  <StatusBadge status={b.status} />
                </td>
                <td className="py-3">{formatRupiah(b.total)}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </div>
    );
  }

  if (section === "pengaturan") {
    const settings = await getAdminSettings();
    const SETTING_LABELS: Record<string, string> = {
      hold_duration_minutes: "Durasi Penahanan Slot (Menit)",
      admin_whatsapp_number: "Nomor WhatsApp Admin",
      points_multiplier_idr: "Kelipatan Rupiah per 1 Poin",
      auto_cancel_expired_holds: "Lepas Otomatis Slot Kedaluwarsa",
    };
    return (
      <div className="space-y-6">
        <PageHeading
          title="Pengaturan operasional"
          subtitle="Atur durasi penahanan slot, kontak WhatsApp admin, dan aturan poin member."
        />
        <div className="grid gap-3">
          {settings.map((s) => (
            <Card key={s.key}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <p className="text-sm font-semibold text-kaktus-text">
                    {SETTING_LABELS[s.key] ?? s.key}
                  </p>
                  <p className="mt-1 text-xs text-kaktus-muted">
                    {s.description}
                  </p>
                </div>
                <SettingForm settingKey={s.key} value={s.value} />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return <PageHeading title="Admin" subtitle="Halaman tidak ditemukan." />;
}

function PageHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header>
      <h1 className="font-serif text-3xl font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-kaktus-muted">{subtitle}</p>
    </header>
  );
}
function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-xs text-kaktus-muted">{label}</p>
        <p className="mt-2 text-2xl font-semibold">{value}</p>
      </CardContent>
    </Card>
  );
}
function DataTable({
  headers,
  children,
  emptyMessage = "Belum ada data untuk ditampilkan.",
}: {
  headers: string[];
  children: React.ReactNode;
  emptyMessage?: string;
}) {
  const isEmpty = React.Children.count(children) === 0;
  return (
    <Card>
      <CardContent className="overflow-x-auto p-5">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-kaktus-border text-xs text-kaktus-muted">
            <tr>
              {headers.map((h) => (
                <th key={h} className="pb-3 pr-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-kaktus-border">
            {isEmpty ? (
              <tr>
                <td
                  colSpan={headers.length}
                  className="py-8 text-center text-xs text-kaktus-muted"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              children
            )}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
