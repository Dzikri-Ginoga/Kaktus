import { timingSafeEqual } from "crypto";
import type { PrismaClient } from "@prisma/client";
import { db as defaultPrisma } from "../../../lib/db";
import {
  computeWorkerPerformanceEda,
  type WorkerPerformanceSummary,
} from "./worker-performance-eda";

export const WORKER_PERFORMANCE_SNAPSHOT_KEY = "rolling_30d";
const WINDOW_DAYS = 30;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function getMonthSnapshotKey(period: string): string {
  return `month:${period}`;
}

export function getCurrentWibPeriod(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export function getWibMonthWindow(
  period: string,
  now: Date = new Date(),
): {
  start: Date;
  end: Date;
  effectiveEnd: Date;
  windowDays: number;
} {
  if (!MONTH_PATTERN.test(period)) {
    throw new Error(`Format periode bulan tidak valid: ${period}`);
  }
  const [year, month] = period.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1) - WIB_OFFSET_MS);
  const end = new Date(Date.UTC(year, month, 1) - WIB_OFFSET_MS);
  const effectiveEnd =
    now.getTime() < end.getTime() ? now : new Date(end.getTime() - 1);
  const spanMs = Math.max(
    24 * 60 * 60 * 1000,
    effectiveEnd.getTime() - start.getTime(),
  );
  const windowDays = Math.max(1, Math.ceil(spanMs / (24 * 60 * 60 * 1000)));
  return { start, end, effectiveEnd, windowDays };
}

export function verifyCronBearerToken(
  authHeader: string | null,
  expectedSecret: string | undefined,
): { authorized: boolean; status: number; error?: string } {
  if (!expectedSecret) {
    return {
      authorized: false,
      status: 503,
      error: "CRON_SECRET belum dikonfigurasi",
    };
  }

  const provided = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  const expectedBuf = Buffer.from(expectedSecret);
  const providedBuf = Buffer.from(provided);
  const isValid =
    providedBuf.length === expectedBuf.length &&
    timingSafeEqual(providedBuf, expectedBuf);

  if (!isValid) {
    return { authorized: false, status: 401, error: "Unauthorized" };
  }

  return { authorized: true, status: 200 };
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.floor(num);
}

function parseNonNegativeInt(
  raw: string | undefined,
  fallback: number,
): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
}

export function isDemoModeEnabled(): boolean {
  return (
    process.env.DEMO_MODE === "true" ||
    process.env.NEXT_PUBLIC_DEMO_MODE === "true"
  );
}

async function computeAndUpsertSnapshot(
  db: PrismaClient,
  params: {
    key: string;
    windowStart: Date;
    effectiveEnd: Date;
    windowDays: number;
    now: Date;
  },
): Promise<{
  ok: boolean;
  summary?: WorkerPerformanceSummary;
  error?: string;
}> {
  const { key, windowStart, effectiveEnd, windowDays, now } = params;

  try {
    const [settings, workers, shifts, reports] = await Promise.all([
      db.systemSetting.findMany({
        where: {
          key: {
            in: [
              "monitoring_interval_minutes",
              "monitoring_tolerance_minutes",
              "monitoring_shift_grace_minutes",
            ],
          },
        },
        select: { key: true, value: true },
      }),
      db.user.findMany({
        where: { role: "WORKER" },
        select: { id: true, name: true, email: true },
      }),
      db.workerShift.findMany({
        where: {
          startsAt: { gte: windowStart, lte: effectiveEnd },
        },
        select: {
          id: true,
          workerId: true,
          roomId: true,
          startsAt: true,
          endsAt: true,
          notes: true,
        },
      }),
      db.monitoringReport.findMany({
        where: {
          createdAt: { gte: windowStart, lte: effectiveEnd },
        },
        select: {
          id: true,
          workerId: true,
          shiftId: true,
          roomId: true,
          cleanlinessStatus: true,
          furnitureStatus: true,
          outletsStatus: true,
          acStatus: true,
          plantsStatus: true,
          photoUrl: true,
          notes: true,
          createdAt: true,
        },
      }),
    ]);

    const settingMap = new Map(settings.map((s) => [s.key, s.value]));
    const summary = computeWorkerPerformanceEda(
      { workers, shifts, reports },
      {
        intervalMinutes: parsePositiveInt(
          settingMap.get("monitoring_interval_minutes"),
          60,
        ),
        toleranceMinutes: parseNonNegativeInt(
          settingMap.get("monitoring_tolerance_minutes"),
          10,
        ),
        graceMinutes: parseNonNegativeInt(
          settingMap.get("monitoring_shift_grace_minutes"),
          15,
        ),
        windowDays,
        demoMode: isDemoModeEnabled(),
        now: effectiveEnd,
      },
    );

    await db.workerPerformanceSnapshot.upsert({
      where: { key },
      create: {
        key,
        windowDays,
        dataJson: summary as unknown as object,
        computedAt: now,
        lastAttemptAt: now,
        lastStatus: "OK",
        lastError: null,
      },
      update: {
        windowDays,
        dataJson: summary as unknown as object,
        computedAt: now,
        lastAttemptAt: now,
        lastStatus: "OK",
        lastError: null,
      },
    });

    return { ok: true, summary };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menghitung ringkasan performa pekerja";

    // Catat status gagal TANPA menimpa dataJson & computedAt terakhir yang masih valid
    try {
      await db.workerPerformanceSnapshot.upsert({
        where: { key },
        create: {
          key,
          windowDays,
          lastAttemptAt: now,
          lastStatus: "FAILED",
          lastError: message.slice(0, 500),
        },
        update: {
          lastAttemptAt: now,
          lastStatus: "FAILED",
          lastError: message.slice(0, 500),
        },
      });
    } catch {
      // Abaikan error sekunder saat mencatat kegagalan
    }

    return { ok: false, error: message };
  }
}

export async function refreshWorkerPerformanceForMonth(
  period: string,
  db: PrismaClient = defaultPrisma,
  now: Date = new Date(),
): Promise<{
  ok: boolean;
  summary?: WorkerPerformanceSummary;
  error?: string;
}> {
  const { start, effectiveEnd, windowDays } = getWibMonthWindow(period, now);
  return computeAndUpsertSnapshot(db, {
    key: getMonthSnapshotKey(period),
    windowStart: start,
    effectiveEnd,
    windowDays,
    now,
  });
}

export async function refreshWorkerPerformanceSnapshot(
  db: PrismaClient = defaultPrisma,
  now: Date = new Date(),
): Promise<{
  ok: boolean;
  summary?: WorkerPerformanceSummary;
  error?: string;
}> {
  const windowStart = new Date(
    now.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000,
  );
  const rollingResult = await computeAndUpsertSnapshot(db, {
    key: WORKER_PERFORMANCE_SNAPSHOT_KEY,
    windowStart,
    effectiveEnd: now,
    windowDays: WINDOW_DAYS,
    now,
  });

  if (rollingResult.ok) {
    const currentPeriod = getCurrentWibPeriod(now);
    await refreshWorkerPerformanceForMonth(currentPeriod, db, now).catch(
      () => undefined,
    );
  }

  return rollingResult;
}
