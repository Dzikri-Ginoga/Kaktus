export interface WorkerPerformanceConfig {
  intervalMinutes: number;
  toleranceMinutes: number;
  graceMinutes: number;
  windowDays: number;
  demoMode: boolean;
  now: Date;
}

export interface EdaWorkerRow {
  id: string;
  name: string;
  email: string | null;
}

export interface EdaShiftRow {
  id: string;
  workerId: string;
  roomId: string | null;
  startsAt: Date;
  endsAt: Date;
  notes: string | null;
}

export interface EdaReportRow {
  id: string;
  workerId: string;
  shiftId: string | null;
  roomId: string | null;
  cleanlinessStatus: string;
  furnitureStatus: string;
  outletsStatus: string;
  acStatus: string;
  plantsStatus: string;
  photoUrl: string | null;
  notes: string | null;
  createdAt: Date;
}

export interface WorkerPerformanceWorkerRow {
  workerId: string;
  workerName: string;
  scheduledShifts: number;
  completedShifts: number;
  excusedShifts: number;
  absentShifts: number;
  expectedSlots: number;
  completedSlots: number;
  coveragePct: number;
  missedSlots: number;
  missedPct: number;
  totalReports: number;
  onTimeReports: number;
  earlyReports: number;
  lateReports: number;
  onTimePct: number;
  earlyPct: number;
  latePct: number;
  avgLateMinutes: number;
  maxLateMinutes: number;
  wrongRoomReports: number;
  incompleteReports: number;
  outsideShiftReports: number;
}

export interface WorkerPerformanceHourRow {
  hourWib: number;
  hourLabel: string;
  periodLabel: "Pagi" | "Siang" | "Malam";
  expectedSlots: number;
  completedSlots: number;
  missedSlots: number;
  missedPct: number;
  totalReports: number;
  lateReports: number;
  avgLateMinutes: number;
}

export interface WorkerPerformanceSummary {
  windowDays: number;
  periodStartIso: string;
  periodEndIso: string;
  isDemoData: boolean;
  config: {
    intervalMinutes: number;
    toleranceMinutes: number;
    graceMinutes: number;
  };
  totals: {
    expectedSlots: number;
    completedSlots: number;
    coveragePct: number;
    missedSlots: number;
    missedPct: number;
    totalReports: number;
    onTimeReports: number;
    onTimePct: number;
    earlyReports: number;
    earlyPct: number;
    lateReports: number;
    latePct: number;
    wrongRoomReports: number;
    incompleteReports: number;
    outsideShiftReports: number;
  };
  workers: WorkerPerformanceWorkerRow[];
  hourlyMissed: WorkerPerformanceHourRow[];
  conclusions: {
    workerChart: string;
    hourlyChart: string;
  };
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const SEED_EMAIL_PATTERN = /^seed-worker-.*@seed\.kaktus\.test$/i;

const VALID_CONDITIONS = {
  cleanlinessStatus: new Set(["bersih", "perlu_dibersihkan"]),
  furnitureStatus: new Set(["rapi", "perlu_dirapikan"]),
  outletsStatus: new Set(["normal", "rusak"]),
  acStatus: new Set(["dingin", "tidak_dingin"]),
  plantsStatus: new Set(["segar", "perlu_perawatan"]),
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

export function getWibHour(timestampMs: number): number {
  return new Date(timestampMs + WIB_OFFSET_MS).getUTCHours();
}

function getWibPeriodLabel(hourWib: number): "Pagi" | "Siang" | "Malam" {
  if (hourWib < 12) return "Pagi";
  if (hourWib < 17) return "Siang";
  return "Malam";
}

function isSeedNote(notes: string | null | undefined): boolean {
  return Boolean(notes && notes.trim().startsWith("[Seed]"));
}

function isDemoNote(notes: string | null | undefined): boolean {
  return Boolean(notes && /^\[(seed|demo)\]/i.test(notes.trim()));
}

function formatHourDot(hourWib: number): string {
  return `${String(hourWib).padStart(2, "0")}.00`;
}

function formatTiedHoursWib(hours: number[]): string {
  const sorted = [...new Set(hours)].sort((a, b) => a - b);
  if (sorted.length === 0) return "";
  if (sorted.length === 1) return `pukul ${formatHourDot(sorted[0])} WIB`;

  // Kelompokkan jam berurutan menjadi rentang (mis. 08.00–11.00) jika panjang >= 3
  const segments: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) {
      j += 1;
    }
    if (j - i + 1 >= 3) {
      segments.push(`${formatHourDot(sorted[i])}–${formatHourDot(sorted[j])}`);
    } else {
      for (let k = i; k <= j; k += 1) {
        segments.push(formatHourDot(sorted[k]));
      }
    }
    i = j + 1;
  }

  if (segments.length === 1) return `pukul ${segments[0]} WIB`;
  if (segments.length === 2)
    return `pukul ${segments[0]} dan ${segments[1]} WIB`;
  return `pukul ${segments.slice(0, -1).join(", ")}, dan ${segments[segments.length - 1]} WIB`;
}

function parseShiftAttendance(
  notes: string | null | undefined,
): "selesai" | "izin" | "absen" {
  const normalized = (notes ?? "")
    .replace(/\[seed\]/gi, "")
    .trim()
    .toLowerCase();
  if (normalized === "izin") return "izin";
  if (normalized === "absen") return "absen";
  return "selesai";
}

function isIncompleteReport(r: EdaReportRow): boolean {
  if (!r.photoUrl || !r.photoUrl.trim()) return true;
  if (!r.roomId) return true;
  if (!VALID_CONDITIONS.cleanlinessStatus.has(r.cleanlinessStatus)) return true;
  if (!VALID_CONDITIONS.furnitureStatus.has(r.furnitureStatus)) return true;
  if (!VALID_CONDITIONS.outletsStatus.has(r.outletsStatus)) return true;
  if (!VALID_CONDITIONS.acStatus.has(r.acStatus)) return true;
  if (!VALID_CONDITIONS.plantsStatus.has(r.plantsStatus)) return true;
  return false;
}

export function computeSlotDeltaMinutes(
  createdAt: Date,
  intervalMinutes: number,
): number {
  const intervalSec = intervalMinutes * 60;
  const wibDate = new Date(createdAt.getTime() + WIB_OFFSET_MS);
  const secOfDay =
    wibDate.getUTCHours() * 3600 +
    wibDate.getUTCMinutes() * 60 +
    wibDate.getUTCSeconds() +
    wibDate.getUTCMilliseconds() / 1000;
  const modMin = (secOfDay % intervalSec) / 60;
  return modMin > intervalMinutes / 2 ? modMin - intervalMinutes : modMin;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function buildConclusions(
  workers: WorkerPerformanceWorkerRow[],
  hourlyMissed: WorkerPerformanceHourRow[],
  totals: WorkerPerformanceSummary["totals"],
): WorkerPerformanceSummary["conclusions"] {
  let workerChart =
    "Belum ada jadwal pengecekan ruangan yang tercatat pada periode ini.";
  const activeWorkers = workers.filter(
    (w) => w.expectedSlots > 0 || w.totalReports > 0,
  );
  if (activeWorkers.length > 0) {
    const worstMissed = [...activeWorkers].sort(
      (a, b) => b.missedSlots - a.missedSlots || b.lateReports - a.lateReports,
    )[0];
    const bestCoverage = [...activeWorkers].sort(
      (a, b) => b.coveragePct - a.coveragePct || b.onTimePct - a.onTimePct,
    )[0];
    if (totals.missedSlots === 0 && totals.lateReports === 0) {
      workerChart = `Semua ${activeWorkers.length} pekerja menyelesaikan pengecekan sesuai jadwal tanpa keterlambatan.`;
    } else if (worstMissed && worstMissed.missedSlots > 0) {
      workerChart = `${worstMissed.workerName} paling banyak melewatkan pengecekan (${worstMissed.missedSlots} dari ${worstMissed.expectedSlots} jadwal), sedangkan ${bestCoverage.workerName} paling rajin melakukan pengecekan (${bestCoverage.coveragePct}%).`;
    } else {
      workerChart = `Seluruh jadwal pengecekan terisi (${totals.completedSlots} dari ${totals.expectedSlots}), dengan ${totals.lateReports} jadwal tercatat terlambat.`;
    }
  }

  let hourlyChart =
    "Belum ada data jam operasional untuk menghitung waktu pengecekan yang terlewat.";
  const hoursWithExpected = hourlyMissed.filter((h) => h.expectedSlots > 0);
  if (hoursWithExpected.length > 0) {
    const maxMissed = Math.max(...hoursWithExpected.map((h) => h.missedSlots));
    if (maxMissed > 0) {
      const tiedHours = hoursWithExpected.filter(
        (h) => h.missedSlots === maxMissed,
      );
      const tiedLabel = formatTiedHoursWib(tiedHours.map((h) => h.hourWib));
      const sample = tiedHours[0];
      hourlyChart = `Pengecekan paling sering terlewat terjadi pada ${tiedLabel} (${sample.missedSlots} dari ${sample.expectedSlots} jadwal, ${sample.missedPct}%).`;
    } else {
      hourlyChart =
        "Tidak ada pengecekan yang terlewat di semua jam operasional pada periode ini.";
    }
  }

  return { workerChart, hourlyChart };
}

/**
 * Menghitung metrik performa pekerja dan monitoring ruangan (EDA 3).
 * Rumus disamakan dengan notebooks/03_eda_room_monitoring.ipynb (Form 2).
 */
export function computeWorkerPerformanceEda(
  input: {
    workers: EdaWorkerRow[];
    shifts: EdaShiftRow[];
    reports: EdaReportRow[];
  },
  config: WorkerPerformanceConfig,
): WorkerPerformanceSummary {
  const intervalMinutes = Math.max(5, Math.floor(config.intervalMinutes || 60));
  const toleranceMinutes = Math.max(0, config.toleranceMinutes ?? 10);
  const graceMinutes = Math.max(0, config.graceMinutes ?? 15);
  const windowDays = Math.max(1, Math.floor(config.windowDays || 30));
  const nowMs = config.now.getTime();
  const periodStartMs = nowMs - windowDays * 24 * 60 * 60 * 1000;
  const intervalMs = intervalMinutes * 60_000;
  const toleranceMs = toleranceMinutes * 60_000;
  const graceMs = graceMinutes * 60_000;

  const excludedWorkerIds = new Set<string>();
  const workerMap = new Map<string, EdaWorkerRow>();
  let sawDemoOrSeedData = false;

  for (const w of input.workers) {
    const isSeedWorker = Boolean(w.email && SEED_EMAIL_PATTERN.test(w.email));
    if (!config.demoMode && isSeedWorker) {
      excludedWorkerIds.add(w.id);
      continue;
    }
    if (isSeedWorker) sawDemoOrSeedData = true;
    workerMap.set(w.id, w);
  }

  const filteredShifts = input.shifts.filter((s) => {
    const seed = isSeedNote(s.notes);
    if (!config.demoMode && seed) return false;
    if (excludedWorkerIds.has(s.workerId)) return false;
    if (s.startsAt.getTime() > nowMs) return false;
    if (seed || isDemoNote(s.notes)) sawDemoOrSeedData = true;
    return true;
  });

  const filteredReports = input.reports
    .filter((r) => {
      const seed = isSeedNote(r.notes);
      if (!config.demoMode && seed) return false;
      if (excludedWorkerIds.has(r.workerId)) return false;
      if (r.createdAt.getTime() > nowMs) return false;
      if (seed || isDemoNote(r.notes)) sawDemoOrSeedData = true;
      return true;
    })
    // Urutkan kronologis agar laporan pertama yang masuk di slot yang sama menjadi wakil slot (keep="first")
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  interface ShiftMeta {
    shift: EdaShiftRow;
    attendance: "selesai" | "izin" | "absen";
    expectedSlotTimes: number[];
    firstSlotMs: number;
    lastSlotMs: number;
  }

  const shiftMetaMap = new Map<string, ShiftMeta>();
  const hourlyExpected = new Map<number, number>();

  for (const s of filteredShifts) {
    const attendance = parseShiftAttendance(s.notes);
    const startMs = s.startsAt.getTime();
    const endMs = s.endsAt.getTime();
    const durationMin = Math.max(0, (endMs - startMs) / 60_000);
    const totalShiftSlots = Math.floor(durationMin / intervalMinutes);
    const expectedSlotTimes: number[] = [];

    if (attendance === "selesai" && totalShiftSlots > 0) {
      for (let k = 0; k < totalShiftSlots; k += 1) {
        const slotMs = startMs + k * intervalMs;
        // Slot yang belum melewati batas toleransi saat `now` tidak dihitung terlewat
        if (slotMs + toleranceMs <= nowMs) {
          expectedSlotTimes.push(slotMs);
          const hr = getWibHour(slotMs);
          hourlyExpected.set(hr, (hourlyExpected.get(hr) ?? 0) + 1);
        }
      }
    }

    const firstSlotMs = startMs;
    const lastSlotMs =
      totalShiftSlots > 0
        ? startMs + (totalShiftSlots - 1) * intervalMs
        : startMs;

    shiftMetaMap.set(s.id, {
      shift: s,
      attendance,
      expectedSlotTimes,
      firstSlotMs,
      lastSlotMs,
    });
  }

  // Track distinct (shiftId, clippedSlotMs) per worker & globally & per hour
  const workerSlotSets = new Map<string, Set<string>>();
  const hourlySlotSets = new Map<number, Set<string>>();
  const globalSlotSet = new Set<string>();

  interface WorkerAcc {
    totalReports: number;
    onTime: number;
    early: number;
    late: number;
    lateDeltas: number[];
    wrongRoom: number;
    incomplete: number;
    outsideShift: number;
  }

  const workerAccMap = new Map<string, WorkerAcc>();
  const ensureWorkerAcc = (workerId: string): WorkerAcc => {
    let acc = workerAccMap.get(workerId);
    if (!acc) {
      acc = {
        totalReports: 0,
        onTime: 0,
        early: 0,
        late: 0,
        lateDeltas: [],
        wrongRoom: 0,
        incomplete: 0,
        outsideShift: 0,
      };
      workerAccMap.set(workerId, acc);
    }
    return acc;
  };

  interface HourAcc {
    totalReports: number;
    lateReports: number;
    lateDeltas: number[];
  }
  const hourlyReportAcc = new Map<number, HourAcc>();
  const ensureHourAcc = (hr: number): HourAcc => {
    let acc = hourlyReportAcc.get(hr);
    if (!acc) {
      acc = { totalReports: 0, lateReports: 0, lateDeltas: [] };
      hourlyReportAcc.set(hr, acc);
    }
    return acc;
  };

  let totalOnTime = 0;
  let totalEarly = 0;
  let totalLate = 0;
  let totalWrongRoom = 0;
  let totalIncomplete = 0;
  let totalOutsideShift = 0;

  for (const r of filteredReports) {
    const acc = ensureWorkerAcc(r.workerId);
    acc.totalReports += 1;

    const deltaMin = computeSlotDeltaMinutes(r.createdAt, intervalMinutes);
    const isOnTime = Math.abs(deltaMin) <= toleranceMinutes;
    const isEarly = deltaMin < -toleranceMinutes;
    const isLate = deltaMin > toleranceMinutes;

    const reportHr = getWibHour(r.createdAt.getTime());
    const hAcc = ensureHourAcc(reportHr);
    hAcc.totalReports += 1;
    if (isLate) {
      hAcc.lateReports += 1;
      hAcc.lateDeltas.push(deltaMin);
    }

    if (isIncompleteReport(r)) {
      acc.incomplete += 1;
      totalIncomplete += 1;
    }

    const sMeta = r.shiftId ? shiftMetaMap.get(r.shiftId) : undefined;
    if (sMeta) {
      const sStart = sMeta.shift.startsAt.getTime();
      const sEnd = sMeta.shift.endsAt.getTime();
      const rMs = r.createdAt.getTime();
      if (rMs < sStart - graceMs || rMs > sEnd + graceMs) {
        acc.outsideShift += 1;
        totalOutsideShift += 1;
      }

      if (sMeta.shift.roomId && r.roomId && r.roomId !== sMeta.shift.roomId) {
        acc.wrongRoom += 1;
        totalWrongRoom += 1;
      }

      if (
        sMeta.attendance === "selesai" &&
        sMeta.expectedSlotTimes.length > 0
      ) {
        const nearestSlotMs =
          Math.round((rMs - deltaMin * 60_000) / 60_000) * 60_000;
        const maxEligibleSlot =
          sMeta.expectedSlotTimes[sMeta.expectedSlotTimes.length - 1];
        const clippedSlotMs = clamp(
          nearestSlotMs,
          sMeta.firstSlotMs,
          maxEligibleSlot,
        );
        const slotKey = `${sMeta.shift.id}:${clippedSlotMs}`;

        // Satuan disamakan per jadwal pengecekan (slot):
        // bila ada 2+ laporan di slot yang sama, hanya laporan pertama yang dihitung sebagai wakil slot.
        if (!globalSlotSet.has(slotKey)) {
          globalSlotSet.add(slotKey);

          let wSet = workerSlotSets.get(r.workerId);
          if (!wSet) {
            wSet = new Set<string>();
            workerSlotSets.set(r.workerId, wSet);
          }
          wSet.add(slotKey);

          const slotHr = getWibHour(clippedSlotMs);
          let hSet = hourlySlotSets.get(slotHr);
          if (!hSet) {
            hSet = new Set<string>();
            hourlySlotSets.set(slotHr, hSet);
          }
          hSet.add(slotKey);

          if (isOnTime) {
            acc.onTime += 1;
            totalOnTime += 1;
          } else if (isEarly) {
            acc.early += 1;
            totalEarly += 1;
          } else if (isLate) {
            acc.late += 1;
            acc.lateDeltas.push(deltaMin);
            totalLate += 1;
          }
        }
      }
    }
  }

  // Aggregate shifts per worker
  const workerShiftsAcc = new Map<
    string,
    {
      scheduled: number;
      completed: number;
      excused: number;
      absent: number;
      expectedSlots: number;
    }
  >();

  for (const sMeta of shiftMetaMap.values()) {
    const wId = sMeta.shift.workerId;
    let sAcc = workerShiftsAcc.get(wId);
    if (!sAcc) {
      sAcc = {
        scheduled: 0,
        completed: 0,
        excused: 0,
        absent: 0,
        expectedSlots: 0,
      };
      workerShiftsAcc.set(wId, sAcc);
    }
    sAcc.scheduled += 1;
    if (sMeta.attendance === "selesai") sAcc.completed += 1;
    else if (sMeta.attendance === "izin") sAcc.excused += 1;
    else sAcc.absent += 1;
    sAcc.expectedSlots += sMeta.expectedSlotTimes.length;
  }

  const allWorkerIds = new Set<string>([
    ...workerMap.keys(),
    ...workerShiftsAcc.keys(),
    ...workerAccMap.keys(),
  ]);

  const workers: WorkerPerformanceWorkerRow[] = [];
  for (const wId of allWorkerIds) {
    const wInfo = workerMap.get(wId);
    const sAcc = workerShiftsAcc.get(wId) ?? {
      scheduled: 0,
      completed: 0,
      excused: 0,
      absent: 0,
      expectedSlots: 0,
    };
    const rAcc = workerAccMap.get(wId) ?? {
      totalReports: 0,
      onTime: 0,
      early: 0,
      late: 0,
      lateDeltas: [],
      wrongRoom: 0,
      incomplete: 0,
      outsideShift: 0,
    };
    if (sAcc.scheduled === 0 && rAcc.totalReports === 0) continue;
    const completedSlots = workerSlotSets.get(wId)?.size ?? 0;
    const expectedSlots = sAcc.expectedSlots;
    const missedSlots = Math.max(0, expectedSlots - completedSlots);
    const avgLate =
      rAcc.lateDeltas.length > 0
        ? round2(
            rAcc.lateDeltas.reduce((sum, d) => sum + d, 0) /
              rAcc.lateDeltas.length,
          )
        : 0;
    const maxLate =
      rAcc.lateDeltas.length > 0 ? round2(Math.max(...rAcc.lateDeltas)) : 0;

    workers.push({
      workerId: wId,
      workerName: wInfo?.name ?? "Pekerja",
      scheduledShifts: sAcc.scheduled,
      completedShifts: sAcc.completed,
      excusedShifts: sAcc.excused,
      absentShifts: sAcc.absent,
      expectedSlots,
      completedSlots,
      coveragePct: pct(completedSlots, expectedSlots),
      missedSlots,
      missedPct: pct(missedSlots, expectedSlots),
      totalReports: rAcc.totalReports,
      onTimeReports: rAcc.onTime,
      earlyReports: rAcc.early,
      lateReports: rAcc.late,
      onTimePct: pct(rAcc.onTime, expectedSlots),
      earlyPct: pct(rAcc.early, expectedSlots),
      latePct: pct(rAcc.late, expectedSlots),
      avgLateMinutes: avgLate,
      maxLateMinutes: maxLate,
      wrongRoomReports: rAcc.wrongRoom,
      incompleteReports: rAcc.incomplete,
      outsideShiftReports: rAcc.outsideShift,
    });
  }

  workers.sort((a, b) => a.workerName.localeCompare(b.workerName, "id-ID"));

  const allHours = new Set<number>([
    ...hourlyExpected.keys(),
    ...hourlyReportAcc.keys(),
  ]);
  const hourlyMissed: WorkerPerformanceHourRow[] = [...allHours]
    .sort((a, b) => a - b)
    .map((hr) => {
      const exp = hourlyExpected.get(hr) ?? 0;
      const cov = hourlySlotSets.get(hr)?.size ?? 0;
      const miss = Math.max(0, exp - cov);
      const rAcc = hourlyReportAcc.get(hr) ?? {
        totalReports: 0,
        lateReports: 0,
        lateDeltas: [],
      };
      const avgLate =
        rAcc.lateDeltas.length > 0
          ? round2(
              rAcc.lateDeltas.reduce((s, d) => s + d, 0) /
                rAcc.lateDeltas.length,
            )
          : 0;
      return {
        hourWib: hr,
        hourLabel: formatHourDot(hr),
        periodLabel: getWibPeriodLabel(hr),
        expectedSlots: exp,
        completedSlots: cov,
        missedSlots: miss,
        missedPct: pct(miss, exp),
        totalReports: rAcc.totalReports,
        lateReports: rAcc.lateReports,
        avgLateMinutes: avgLate,
      };
    });

  let totalExpectedSlots = 0;
  for (const w of workers) totalExpectedSlots += w.expectedSlots;
  const totalCompletedSlots = globalSlotSet.size;
  const totalMissedSlots = Math.max(
    0,
    totalExpectedSlots - totalCompletedSlots,
  );
  const totalReports = filteredReports.length;

  const totals: WorkerPerformanceSummary["totals"] = {
    expectedSlots: totalExpectedSlots,
    completedSlots: totalCompletedSlots,
    coveragePct: pct(totalCompletedSlots, totalExpectedSlots),
    missedSlots: totalMissedSlots,
    missedPct: pct(totalMissedSlots, totalExpectedSlots),
    totalReports,
    onTimeReports: totalOnTime,
    onTimePct: pct(totalOnTime, totalExpectedSlots),
    earlyReports: totalEarly,
    earlyPct: pct(totalEarly, totalExpectedSlots),
    lateReports: totalLate,
    latePct: pct(totalLate, totalExpectedSlots),
    wrongRoomReports: totalWrongRoom,
    incompleteReports: totalIncomplete,
    outsideShiftReports: totalOutsideShift,
  };

  return {
    windowDays,
    periodStartIso: new Date(periodStartMs).toISOString(),
    periodEndIso: config.now.toISOString(),
    isDemoData: sawDemoOrSeedData,
    config: {
      intervalMinutes,
      toleranceMinutes,
      graceMinutes,
    },
    totals,
    workers,
    hourlyMissed,
    conclusions: buildConclusions(workers, hourlyMissed, totals),
  };
}
