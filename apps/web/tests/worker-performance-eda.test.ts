import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import type { PrismaClient } from "@prisma/client";
import {
  refreshWorkerPerformanceSnapshot,
  verifyCronBearerToken,
} from "../src/features/admin/services/worker-performance-cron";
import {
  computeWorkerPerformanceEda,
  type EdaReportRow,
  type EdaShiftRow,
  type EdaWorkerRow,
} from "../src/features/admin/services/worker-performance-eda";

function wibDate(isoWithoutOffset: string): Date {
  return new Date(`${isoWithoutOffset}+07:00`);
}

test("EDA 3: hitungan worker, slot, tepat waktu, terlambat, salah ruangan, dan tidak lengkap sesuai rumus notebook", () => {
  const workers: EdaWorkerRow[] = [
    { id: "w1", name: "Budi", email: "budi@kaktus.id" },
    { id: "w2", name: "Sari", email: "sari@kaktus.id" },
  ];

  // Shift Budi: 1 selesai (4 jam -> 4 slot: 08, 09, 10, 11), 1 izin, 1 absen
  // Shift Sari: 1 selesai (4 jam -> 4 slot: 12, 13, 14, 15)
  const shifts: EdaShiftRow[] = [
    {
      id: "s1",
      workerId: "w1",
      roomId: "r1",
      startsAt: wibDate("2026-12-01T08:00:00"),
      endsAt: wibDate("2026-12-01T12:00:00"),
      notes: "selesai",
    },
    {
      id: "s2",
      workerId: "w1",
      roomId: "r1",
      startsAt: wibDate("2026-12-02T08:00:00"),
      endsAt: wibDate("2026-12-02T12:00:00"),
      notes: "izin",
    },
    {
      id: "s3",
      workerId: "w1",
      roomId: "r1",
      startsAt: wibDate("2026-12-03T08:00:00"),
      endsAt: wibDate("2026-12-03T12:00:00"),
      notes: "absen",
    },
    {
      id: "s4",
      workerId: "w2",
      roomId: "r2",
      startsAt: wibDate("2026-12-01T12:00:00"),
      endsAt: wibDate("2026-12-01T16:00:00"),
      notes: null,
    },
  ];

  const reports: EdaReportRow[] = [
    // Budi slot 08:00 -> 08:05 (+5 mnt, Tepat Waktu)
    {
      id: "rep1",
      workerId: "w1",
      shiftId: "s1",
      roomId: "r1",
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      photoUrl: "https://example.com/1.jpg",
      notes: null,
      createdAt: wibDate("2026-12-01T08:05:00"),
    },
    // Budi slot 09:00 -> 09:20 (+20 mnt, Terlambat) + salah ruangan (r2 != r1) + foto kosong (incomplete)
    {
      id: "rep2",
      workerId: "w1",
      shiftId: "s1",
      roomId: "r2",
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      photoUrl: null,
      notes: null,
      createdAt: wibDate("2026-12-01T09:20:00"),
    },
    // Budi slot 10:00 -> 09:45 (-15 mnt, Terlalu Awal)
    {
      id: "rep3",
      workerId: "w1",
      shiftId: "s1",
      roomId: "r1",
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      photoUrl: "https://example.com/3.jpg",
      notes: null,
      createdAt: wibDate("2026-12-01T09:45:00"),
    },
    // Duplikat di slot 10:00 yang sama (10:04, Tepat Waktu) -> slot tetap terhitung 1 kali
    {
      id: "rep4",
      workerId: "w1",
      shiftId: "s1",
      roomId: "r1",
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      photoUrl: "https://example.com/4.jpg",
      notes: null,
      createdAt: wibDate("2026-12-01T10:04:00"),
    },
    // Sari tidak mengirim laporan sama sekali -> 4 slot terlewat
  ];

  const summary = computeWorkerPerformanceEda(
    { workers, shifts, reports },
    {
      intervalMinutes: 60,
      toleranceMinutes: 10,
      graceMinutes: 15,
      windowDays: 30,
      demoMode: false,
      now: wibDate("2026-12-05T10:00:00"),
    },
  );

  assert.equal(summary.isDemoData, false);
  assert.equal(summary.totals.expectedSlots, 8);
  assert.equal(summary.totals.completedSlots, 3);
  assert.equal(summary.totals.missedSlots, 5);
  assert.equal(summary.totals.coveragePct, 38);
  assert.equal(summary.totals.missedPct, 63);
  assert.equal(summary.totals.totalReports, 4);
  // Satuan per jadwal pengecekan (slot): duplikat rep3 (09:45) & rep4 (10:04) di slot 10:00 dihitung 1 (rep3 pertama)
  assert.equal(summary.totals.onTimeReports, 1);
  assert.equal(summary.totals.earlyReports, 1);
  assert.equal(summary.totals.lateReports, 1);
  assert.equal(
    summary.totals.onTimeReports +
      summary.totals.earlyReports +
      summary.totals.lateReports,
    summary.totals.completedSlots,
  );
  assert.equal(
    summary.totals.completedSlots + summary.totals.missedSlots,
    summary.totals.expectedSlots,
  );
  assert.equal(summary.totals.wrongRoomReports, 1);
  assert.equal(summary.totals.incompleteReports, 1);
  assert.ok(!summary.conclusions.workerChart.includes("cakupan"));

  const budi = summary.workers.find((w) => w.workerId === "w1");
  assert.ok(budi);
  assert.equal(budi.scheduledShifts, 3);
  assert.equal(budi.completedShifts, 1);
  assert.equal(budi.excusedShifts, 1);
  assert.equal(budi.absentShifts, 1);
  assert.equal(budi.expectedSlots, 4);
  assert.equal(budi.completedSlots, 3); // 08:00, 09:00, 10:00
  assert.equal(budi.missedSlots, 1); // 11:00
  assert.equal(budi.avgLateMinutes, 20);
  assert.equal(budi.wrongRoomReports, 1);
  assert.equal(budi.incompleteReports, 1);

  const sari = summary.workers.find((w) => w.workerId === "w2");
  assert.ok(sari);
  assert.equal(sari.expectedSlots, 4);
  assert.equal(sari.completedSlots, 0);
  assert.equal(sari.missedSlots, 4);
});

test("EDA 3: referensi CSV notebook konsisten dengan formula Form 2", () => {
  const csvPath = path.resolve(
    process.cwd(),
    "../../notebooks/outputs/monitoring_worker_summary.csv",
  );
  const raw = fs.readFileSync(csvPath, "utf8").trim().split("\n");
  assert.ok(raw.length > 1, "CSV harus memiliki baris data");
  const headers = raw[0].split(",");
  const idx = (name: string) => headers.indexOf(name);

  for (let i = 1; i < raw.length; i += 1) {
    const cols = raw[i].split(",");
    const shiftSel = Number(cols[idx("shift_selesai")]);
    const exp = Number(cols[idx("slot_diharapkan_f2")]);
    const cov = Number(cols[idx("slot_dikerjakan_f2")]);
    const miss = Number(cols[idx("slot_terlewat_f2")]);
    assert.equal(exp, shiftSel * 4);
    assert.equal(cov + miss, exp);
  }
});

test("EDA 3: shift lintas hari WIB dihitung pada jam 22, 23, 00, 01 WIB", () => {
  const workers: EdaWorkerRow[] = [
    { id: "w1", name: "Malam", email: "malam@kaktus.id" },
  ];
  const shifts: EdaShiftRow[] = [
    {
      id: "s-night",
      workerId: "w1",
      roomId: "r1",
      startsAt: wibDate("2026-12-01T22:00:00"),
      endsAt: wibDate("2026-12-02T02:00:00"),
      notes: null,
    },
  ];
  const reports: EdaReportRow[] = [
    {
      id: "rep-night",
      workerId: "w1",
      shiftId: "s-night",
      roomId: "r1",
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      photoUrl: "https://example.com/n.jpg",
      notes: null,
      createdAt: wibDate("2026-12-02T00:03:00"),
    },
  ];

  const summary = computeWorkerPerformanceEda(
    { workers, shifts, reports },
    {
      intervalMinutes: 60,
      toleranceMinutes: 10,
      graceMinutes: 15,
      windowDays: 30,
      demoMode: false,
      now: wibDate("2026-12-02T10:00:00"),
    },
  );

  const hours = summary.hourlyMissed
    .map((h) => h.hourWib)
    .sort((a, b) => a - b);
  assert.deepEqual(hours, [0, 1, 22, 23]);
  const hour0 = summary.hourlyMissed.find((h) => h.hourWib === 0);
  assert.equal(hour0?.completedSlots, 1);
  assert.equal(hour0?.missedSlots, 0);
});

test("EDA 3: slot yang belum lewat batas toleransi tidak dihitung terlewat", () => {
  const workers: EdaWorkerRow[] = [
    { id: "w1", name: "Pagi", email: "pagi@kaktus.id" },
  ];
  const shifts: EdaShiftRow[] = [
    {
      id: "s-now",
      workerId: "w1",
      roomId: "r1",
      startsAt: wibDate("2026-12-01T08:00:00"),
      endsAt: wibDate("2026-12-01T12:00:00"),
      notes: null,
    },
  ];

  // Sekarang pukul 09:05 WIB -> slot 08:00 sudah lewat (08:10 <= 09:05),
  // slot 09:00 masih dalam toleransi (09:10 > 09:05), slot 10:00 & 11:00 belum terjadi.
  const summary = computeWorkerPerformanceEda(
    { workers, shifts, reports: [] },
    {
      intervalMinutes: 60,
      toleranceMinutes: 10,
      graceMinutes: 15,
      windowDays: 30,
      demoMode: false,
      now: wibDate("2026-12-01T09:05:00"),
    },
  );

  assert.equal(summary.totals.expectedSlots, 1);
  assert.equal(summary.totals.missedSlots, 1);
});

test("EDA 3: data [Seed] dikecualikan secara default dan tampil saat demoMode aktif", () => {
  const workers: EdaWorkerRow[] = [
    {
      id: "w-seed",
      name: "Staf Seed",
      email: "seed-worker-1@seed.kaktus.test",
    },
    { id: "w-real", name: "Staf Asli", email: "asli@kaktus.id" },
  ];
  const shifts: EdaShiftRow[] = [
    {
      id: "s-seed",
      workerId: "w-seed",
      roomId: "r1",
      startsAt: wibDate("2026-12-01T08:00:00"),
      endsAt: wibDate("2026-12-01T12:00:00"),
      notes: "[Seed] selesai",
    },
    {
      id: "s-real",
      workerId: "w-real",
      roomId: "r1",
      startsAt: wibDate("2026-12-01T08:00:00"),
      endsAt: wibDate("2026-12-01T12:00:00"),
      notes: null,
    },
  ];

  const prod = computeWorkerPerformanceEda(
    { workers, shifts, reports: [] },
    {
      intervalMinutes: 60,
      toleranceMinutes: 10,
      graceMinutes: 15,
      windowDays: 30,
      demoMode: false,
      now: wibDate("2026-12-02T10:00:00"),
    },
  );
  assert.equal(prod.isDemoData, false);
  assert.equal(prod.workers.length, 1);
  assert.equal(prod.workers[0].workerId, "w-real");

  const demo = computeWorkerPerformanceEda(
    { workers, shifts, reports: [] },
    {
      intervalMinutes: 60,
      toleranceMinutes: 10,
      graceMinutes: 15,
      windowDays: 30,
      demoMode: true,
      now: wibDate("2026-12-02T10:00:00"),
    },
  );
  assert.equal(demo.isDemoData, true);
  assert.equal(demo.workers.length, 2);
});

test("EDA 3: interval dan toleransi dinamis dari konfigurasi mengubah jumlah slot & status tepat waktu", () => {
  const workers: EdaWorkerRow[] = [
    { id: "w1", name: "Andi", email: "andi@kaktus.id" },
  ];
  const shifts: EdaShiftRow[] = [
    {
      id: "s1",
      workerId: "w1",
      roomId: "r1",
      startsAt: wibDate("2026-12-01T08:00:00"),
      endsAt: wibDate("2026-12-01T12:00:00"),
      notes: null,
    },
  ];
  const reports: EdaReportRow[] = [
    {
      id: "r1",
      workerId: "w1",
      shiftId: "s1",
      roomId: "r1",
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      photoUrl: "https://example.com/1.jpg",
      notes: null,
      createdAt: wibDate("2026-12-01T08:06:00"),
    },
  ];

  const summary = computeWorkerPerformanceEda(
    { workers, shifts, reports },
    {
      intervalMinutes: 30,
      toleranceMinutes: 5,
      graceMinutes: 10,
      windowDays: 30,
      demoMode: false,
      now: wibDate("2026-12-02T10:00:00"),
    },
  );

  // 4 jam / 30 menit = 8 slot; 08:06 > 08:00 + 5 menit -> Terlambat
  assert.equal(summary.totals.expectedSlots, 8);
  assert.equal(summary.totals.lateReports, 1);
  assert.equal(summary.totals.onTimeReports, 0);
});

test("Cron auth: memvalidasi CRON_SECRET dengan Bearer token", () => {
  assert.equal(verifyCronBearerToken("Bearer abc", undefined).status, 503);
  assert.equal(verifyCronBearerToken(null, "secret123").status, 401);
  assert.equal(verifyCronBearerToken("Bearer wrong", "secret123").status, 401);
  const ok = verifyCronBearerToken("Bearer secret123", "secret123");
  assert.equal(ok.authorized, true);
  assert.equal(ok.status, 200);
});

test("Cron snapshot: idempoten dan tidak menimpa dataJson terakhir saat terjadi error", async () => {
  let storedRow: {
    dataJson: unknown;
    computedAt: Date | null;
    lastAttemptAt: Date | null;
    lastStatus: string;
    lastError: string | null;
  } | null = null;
  const getStoredRow = () =>
    storedRow as {
      dataJson: unknown;
      computedAt: Date | null;
      lastAttemptAt: Date | null;
      lastStatus: string;
      lastError: string | null;
    } | null;
  let shouldFail = false;

  const mockDb = {
    systemSetting: {
      findMany: async () => [],
    },
    user: {
      findMany: async () => [
        { id: "w1", name: "Budi", email: "budi@kaktus.id" },
      ],
    },
    workerShift: {
      findMany: async () => [
        {
          id: "s1",
          workerId: "w1",
          roomId: "r1",
          startsAt: wibDate("2026-12-01T08:00:00"),
          endsAt: wibDate("2026-12-01T10:00:00"),
          notes: null,
        },
      ],
    },
    monitoringReport: {
      findMany: async () => {
        if (shouldFail) throw new Error("Koneksi DB terputus");
        return [];
      },
    },
    workerPerformanceSnapshot: {
      upsert: async (args: {
        create: typeof storedRow;
        update: Partial<NonNullable<typeof storedRow>>;
      }) => {
        if (!storedRow) {
          storedRow = {
            dataJson: args.create?.dataJson ?? null,
            computedAt: args.create?.computedAt ?? null,
            lastAttemptAt: args.create?.lastAttemptAt ?? null,
            lastStatus: args.create?.lastStatus ?? "OK",
            lastError: args.create?.lastError ?? null,
          };
        } else {
          storedRow = {
            dataJson:
              args.update.dataJson !== undefined
                ? args.update.dataJson
                : storedRow.dataJson,
            computedAt:
              args.update.computedAt !== undefined
                ? args.update.computedAt
                : storedRow.computedAt,
            lastAttemptAt:
              args.update.lastAttemptAt !== undefined
                ? args.update.lastAttemptAt
                : storedRow.lastAttemptAt,
            lastStatus: args.update.lastStatus ?? storedRow.lastStatus,
            lastError:
              args.update.lastError !== undefined
                ? args.update.lastError
                : storedRow.lastError,
          };
        }
        return storedRow;
      },
    },
  } as unknown as PrismaClient;

  const t1 = wibDate("2026-12-02T10:00:00");
  const r1 = await refreshWorkerPerformanceSnapshot(mockDb, t1);
  assert.equal(r1.ok, true);
  assert.equal(getStoredRow()?.lastStatus, "OK");
  const savedDataJson = getStoredRow()?.dataJson;
  const savedComputedAt = getStoredRow()?.computedAt;
  assert.ok(savedDataJson);

  // Jalankan ulang (idempoten)
  const r2 = await refreshWorkerPerformanceSnapshot(mockDb, t1);
  assert.equal(r2.ok, true);
  assert.deepEqual(r2.summary, r1.summary);
  const savedAfterR2 = getStoredRow()?.dataJson;

  // Simulasi gagal pada jam berikutnya -> dataJson & computedAt lama tetap utuh
  shouldFail = true;
  const t2 = wibDate("2026-12-02T11:00:00");
  const r3 = await refreshWorkerPerformanceSnapshot(mockDb, t2);
  assert.equal(r3.ok, false);
  assert.equal(getStoredRow()?.lastStatus, "FAILED");
  assert.equal(getStoredRow()?.lastError, "Koneksi DB terputus");
  assert.equal(getStoredRow()?.dataJson, savedAfterR2);
  assert.equal(getStoredRow()?.computedAt, savedComputedAt);
});

test("EDA 3: jam seri paling sering terlewat disebut semua dengan format 08.00 dan label [DEMO] terdeteksi", () => {
  const workers: EdaWorkerRow[] = [
    { id: "w1", name: "Bima", email: "bima@kaktus.id" },
  ];
  const shifts: EdaShiftRow[] = [
    {
      id: "s1",
      workerId: "w1",
      roomId: "r1",
      startsAt: wibDate("2026-12-01T08:00:00"),
      endsAt: wibDate("2026-12-01T12:00:00"),
      notes: "[DEMO] Patroli Pagi",
    },
  ];
  const summary = computeWorkerPerformanceEda(
    { workers, shifts, reports: [] },
    {
      intervalMinutes: 60,
      toleranceMinutes: 10,
      graceMinutes: 15,
      windowDays: 30,
      demoMode: false,
      now: wibDate("2026-12-02T10:00:00"),
    },
  );

  assert.equal(summary.isDemoData, true);
  assert.equal(summary.hourlyMissed[0].hourLabel, "08.00");
  assert.ok(summary.conclusions.hourlyChart.includes("08.00–11.00 WIB"));
  assert.equal(
    summary.totals.onTimeReports +
      summary.totals.earlyReports +
      summary.totals.lateReports +
      summary.totals.missedSlots,
    summary.totals.expectedSlots,
  );
});
