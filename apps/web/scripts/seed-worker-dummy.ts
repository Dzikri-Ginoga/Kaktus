/**
 * Dummy worker seed for 1 Sep - 30 Nov 2026 (WIB / UTC+7).
 *
 * Safety:
 * - Only runs against localhost / 127.0.0.1 / ::1.
 * - Refuses NODE_ENV=production and databases whose name contains "test".
 * - Idempotent: users keyed by email, shifts by worker+range, reports by shift+note.
 * - --dry-run  : prints plan/counts only, no writes.
 * - --reset    : deletes ONLY seed rows (in one transaction, child first) and
 *                compares deleted counts with the pre-delete SELECT.
 *
 * NOTE: MonitoringReport rows here are written directly to the DB with demo
 * /demo/patrol/*.jpg photo paths. They intentionally bypass
 * createMonitoringReportCore (which requires an owned supabase photo) because
 * this is offline fixture seeding, not a real worker submission.
 *
 * Times are stored as absolute instants. A WIB wall-clock time is built with
 * Date.UTC(year, monthIndex, day, hour - 7, minute), which is the correct UTC
 * instant for Asia/Jakarta (UTC+7, no DST).
 */
import {
  CleanlinessStatus,
  Role,
  ValidationStatus,
  PrismaClient,
  Prisma,
} from "@prisma/client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes, createHash } from "node:crypto";
import { hash } from "bcryptjs";

const SEED_EMAIL_DOMAIN = "seed.kaktus.test";
const SEED_NAME_PREFIX = "[Seed]";
const SEED_NOTE_PREFIX = "[Seed]";
const WORKER_COUNT = 6;
const RANGE_START = new Date(Date.UTC(2026, 8, 1, 0 - 7, 0, 0)); // 1 Sep 2026 00:00 WIB
const RANGE_END = new Date(Date.UTC(2026, 10, 30, 23 - 7, 59, 0)); // 30 Nov 2026 23:59 WIB
const WEEK_COUNT = 13;
const DEMO_PHOTOS = [
  "/demo/patrol/saguaro-clean.jpg",
  "/demo/patrol/gkr-meragukan.jpg",
  "/demo/patrol/parodia-clean.jpg",
  "/demo/patrol/outdoor-blkg-messy.jpg",
];
const MODEL_NAME = "kaktus_efficientnetv2b0";

type Mode = "apply" | "dry-run" | "reset";

function loadEnv() {
  if (process.env.DATABASE_URL) return;
  try {
    const file = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    const line = file
      .split(/\r?\n/)
      .find((entry) => entry.startsWith("DATABASE_URL="));
    if (line) {
      process.env.DATABASE_URL = line
        .slice("DATABASE_URL=".length)
        .trim()
        .replace(/^["']|["']$/g, "");
    }
  } catch {
    // ignore; guard below reports missing URL
  }
}

function guardDatabase() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: NODE_ENV=production.");
  }
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL is not set.");
  const url = new URL(raw);
  if (!["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
    throw new Error(
      `Refusing to seed: DATABASE_URL host must be local (got ${url.hostname}).`,
    );
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (database.toLowerCase().includes("test")) {
    throw new Error(
      `Refusing to seed: database "${database}" looks like a test DB. This seed targets the dev DB.`,
    );
  }
  return { host: url.hostname, database };
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(0x5eed1);
const randInt = (min: number, max: number) =>
  min + Math.floor(rand() * (max - min + 1));

function wib(
  year: number,
  monthIndex: number,
  day: number,
  hour: number,
  minute = 0,
) {
  return new Date(Date.UTC(year, monthIndex, day, hour - 7, minute, 0, 0));
}

function seedEmail(index: number) {
  return `seed-worker-${String(index).padStart(2, "0")}@${SEED_EMAIL_DOMAIN}`;
}

function seedPhone(index: number) {
  return `0899000000${String(index).padStart(2, "0")}`;
}

const SEED_WORKER_NAMES = [
  "Nadia Putri",
  "Fajar Nugroho",
  "Tari Kusuma",
  "Bagas Saputra",
  "Larasati Dewi",
  "Hendra Wijaya",
];

function seedName(index: number) {
  return (
    SEED_WORKER_NAMES[index - 1] ?? `Worker ${String(index).padStart(2, "0")}`
  );
}

const SLOTS = [
  { name: "Pagi", startHour: 8, endHour: 12 },
  { name: "Siang", startHour: 13, endHour: 17 },
  { name: "Malam", startHour: 19, endHour: 23 },
];

function shuffledWeekdays() {
  const days = [0, 1, 2, 3, 4]; // Mon..Fri
  for (let i = days.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [days[i], days[j]] = [days[j], days[i]];
  }
  return days;
}

type PlannedReport = {
  index: number;
  total: number;
  createdAt: Date;
  aiStatus: CleanlinessStatus;
  probMessy: number;
  photoUrl: string;
  cleanlinessStatus: "bersih" | "perlu_dibersihkan";
  furnitureStatus: "rapi" | "perlu_dirapikan";
  outletsStatus: "normal" | "rusak";
  acStatus: "dingin" | "tidak_dingin";
  plantsStatus: "segar" | "perlu_perawatan";
  isCompliant: boolean;
  validationStatus: ValidationStatus;
  validationReason: string;
  viaManual: boolean;
  roomPick: number;
};

type PlannedShift = {
  startsAt: Date;
  endsAt: Date;
  shiftName: string;
  dayOfWeek: number;
  status: "selesai" | "izin" | "absen";
  roomPick: number;
  reports: PlannedReport[];
};

type PlannedWorker = {
  index: number;
  email: string;
  phone: string;
  name: string;
  shifts: PlannedShift[];
};

function buildPlan(): PlannedWorker[] {
  const workers: PlannedWorker[] = [];
  // Monday of the week containing 1 Sep 2026.
  const firstMonday = new Date(Date.UTC(2026, 7, 31));

  for (let w = 1; w <= WORKER_COUNT; w += 1) {
    const shifts: PlannedShift[] = [];
    for (let week = 0; week < WEEK_COUNT; week += 1) {
      const weekMonday = new Date(
        firstMonday.getTime() + week * 7 * 24 * 60 * 60 * 1000,
      );
      const days = shuffledWeekdays();
      const dayCount = 4 + (rand() < 0.5 ? 0 : 1);
      for (let pick = 0; pick < dayCount; pick += 1) {
        const dayOffset = days[pick];
        const date = new Date(
          weekMonday.getTime() + dayOffset * 24 * 60 * 60 * 1000,
        );
        const year = date.getUTCFullYear();
        const month = date.getUTCMonth();
        const dayOfMonth = date.getUTCDate();
        const startHour = SLOTS[randInt(0, SLOTS.length - 1)];
        const startsAt = wib(year, month, dayOfMonth, startHour.startHour);
        const endsAt = wib(year, month, dayOfMonth, startHour.endHour);
        if (startsAt < RANGE_START || endsAt > RANGE_END) continue;
        if (endsAt.getTime() >= Date.now()) continue; // never a running/future shift

        const roll = rand();
        const status: PlannedShift["status"] =
          roll < 0.85 ? "selesai" : roll < 0.92 ? "izin" : "absen";

        const reports: PlannedReport[] = [];
        if (status === "selesai") {
          const total = randInt(1, 3);
          for (let r = 1; r <= total; r += 1) {
            const fraction = 0.2 + rand() * 0.7;
            const createdAt = new Date(
              startsAt.getTime() +
                fraction * (endsAt.getTime() - startsAt.getTime()),
            );
            const aiRoll = rand();
            const aiStatus =
              aiRoll < 0.7
                ? CleanlinessStatus.CLEAN
                : aiRoll < 0.9
                  ? CleanlinessStatus.MERAGUKAN
                  : CleanlinessStatus.MESSY;
            const probMessy =
              aiStatus === CleanlinessStatus.CLEAN
                ? 0.02 + rand() * 0.1
                : aiStatus === CleanlinessStatus.MERAGUKAN
                  ? 0.4 + rand() * 0.2
                  : 0.75 + rand() * 0.2;

            const cleanlinessStatus =
              aiStatus === CleanlinessStatus.MESSY
                ? "perlu_dibersihkan"
                : aiStatus === CleanlinessStatus.MERAGUKAN && rand() < 0.45
                  ? "perlu_dibersihkan"
                  : rand() < 0.06
                    ? "perlu_dibersihkan"
                    : "bersih";
            const furnitureStatus =
              aiStatus === CleanlinessStatus.MESSY && rand() < 0.55
                ? "perlu_dirapikan"
                : rand() < 0.12
                  ? "perlu_dirapikan"
                  : "rapi";
            const outletsStatus = rand() < 0.08 ? "rusak" : "normal";
            const acStatus = rand() < 0.1 ? "tidak_dingin" : "dingin";
            const plantsStatus = rand() < 0.12 ? "perlu_perawatan" : "segar";
            const isCompliant =
              cleanlinessStatus === "bersih" &&
              furnitureStatus === "rapi" &&
              outletsStatus === "normal" &&
              acStatus === "dingin" &&
              plantsStatus === "segar";

            const viaManual = rand() < 0.15;
            const valRoll = rand();
            let validationStatus: ValidationStatus;
            let validationReason: string;
            if (aiStatus === CleanlinessStatus.MERAGUKAN && valRoll < 0.55) {
              validationStatus = ValidationStatus.MERAGUKAN;
              validationReason =
                "Skor AI berada di zona meragukan, perlu cek admin";
            } else if (valRoll < 0.68) {
              validationStatus = ValidationStatus.VALID;
              validationReason = isCompliant
                ? "Foto sesuai area dan jam shift"
                : "Foto valid, ditemukan temuan fasilitas di lapangan";
            } else if (valRoll < 0.84) {
              validationStatus = ValidationStatus.MERAGUKAN;
              validationReason = viaManual
                ? "Input manual tanpa QR, perlu verifikasi manual"
                : "Kondisi ruangan perlu verifikasi ulang admin";
            } else if (valRoll < 0.91) {
              validationStatus = ValidationStatus.DI_LUAR_JAM;
              validationReason =
                "Laporan dikirim mendekati atau di luar jam shift";
            } else if (valRoll < 0.96) {
              validationStatus = ValidationStatus.TANPA_JADWAL;
              validationReason = "Patroli dilakukan di luar ruangan terjadwal";
            } else {
              validationStatus = ValidationStatus.BUKAN_PETUGAS;
              validationReason = "Worker bukan petugas terjadwal pada area ini";
            }

            reports.push({
              index: r,
              total,
              createdAt,
              aiStatus,
              probMessy: Math.round(probMessy * 100) / 100,
              photoUrl: DEMO_PHOTOS[randInt(0, DEMO_PHOTOS.length - 1)],
              cleanlinessStatus,
              furnitureStatus,
              outletsStatus,
              acStatus,
              plantsStatus,
              isCompliant,
              validationStatus,
              validationReason,
              viaManual,
              roomPick: rand() < 0.2 ? -1 : randInt(0, 9999),
            });
          }
        }

        shifts.push({
          startsAt,
          endsAt,
          shiftName: startHour.name,
          dayOfWeek: dayOffset + 1,
          status,
          roomPick: rand() < 0.2 ? -1 : randInt(0, 9999),
          reports,
        });
      }
    }
    workers.push({
      index: w,
      email: seedEmail(w),
      phone: seedPhone(w),
      name: seedName(w),
      shifts,
    });
  }
  return workers;
}

function planTotals(plan: PlannedWorker[]) {
  let shifts = 0;
  let reports = 0;
  for (const worker of plan) {
    shifts += worker.shifts.length;
    for (const shift of worker.shifts) reports += shift.reports.length;
  }
  return { workers: plan.length, shifts, reports };
}

async function resolveRooms(db: PrismaClient) {
  const rooms = await db.room.findMany({
    where: { isActive: true },
    select: { id: true },
    orderBy: { name: "asc" },
  });
  return rooms.map((room) => room.id);
}

function pickDemoRoom(roomIds: string[], roomPick: number) {
  if (!roomIds.length || roomPick < 0) return null;
  return roomIds[roomPick % roomIds.length];
}

async function countExisting(db: PrismaClient, plan: PlannedWorker[]) {
  const emails = plan.map((worker) => worker.email);
  const users = await db.user.findMany({
    where: { email: { in: emails } },
    select: { id: true, email: true },
  });
  const userIds = users.map((user) => user.id);
  const emailToId = new Map(users.map((user) => [user.email, user.id]));

  const existingShifts = userIds.length
    ? await db.workerShift.findMany({
        where: {
          workerId: { in: userIds },
          notes: { startsWith: SEED_NOTE_PREFIX },
        },
        select: { workerId: true, startsAt: true, endsAt: true },
      })
    : [];
  const shiftKeys = new Set(
    existingShifts.map(
      (shift) =>
        `${shift.workerId}|${shift.startsAt.toISOString()}|${shift.endsAt.toISOString()}`,
    ),
  );

  let shiftsToCreate = 0;
  let plannedReports = 0;
  for (const worker of plan) {
    const userId = emailToId.get(worker.email);
    for (const shift of worker.shifts) {
      plannedReports += shift.reports.length;
      const key = userId
        ? `${userId}|${shift.startsAt.toISOString()}|${shift.endsAt.toISOString()}`
        : null;
      if (!key || !shiftKeys.has(key)) shiftsToCreate += 1;
    }
  }

  const existingReports = userIds.length
    ? await db.monitoringReport.count({
        where: {
          workerId: { in: userIds },
          notes: { startsWith: `${SEED_NOTE_PREFIX} report` },
        },
      })
    : 0;

  return {
    existingUsers: users.length,
    existingShifts: existingShifts.length,
    existingReports,
    shiftsToCreate,
    reportsToCreate: Math.max(0, plannedReports - existingReports),
  };
}

async function applySeed(db: PrismaClient, plan: PlannedWorker[]) {
  const roomIds = await resolveRooms(db);
  const discarded = randomBytes(48).toString("hex");
  const passwordHash = await hash(
    createHash("sha256").update(discarded).digest("hex"),
    10,
  );

  // Phone collision check against non-seed users.
  const phones = plan.map((worker) => worker.phone);
  const conflicts = await db.user.findMany({
    where: {
      phone: { in: phones },
      NOT: { email: { endsWith: `@${SEED_EMAIL_DOMAIN}` } },
    },
    select: { phone: true },
  });
  if (conflicts.length) {
    throw new Error(
      `Phone conflict with non-seed users: ${conflicts.map((c) => c.phone).join(", ")}`,
    );
  }

  const now = Date.now();
  return db.$transaction(
    async (tx) => {
      const created = { users: 0, shifts: 0, reports: 0 };
      for (const worker of plan) {
        let user = await tx.user.findUnique({ where: { email: worker.email } });
        if (!user) {
          user = await tx.user.create({
            data: {
              name: worker.name,
              email: worker.email,
              phone: worker.phone,
              passwordHash,
              role: Role.WORKER,
              isActive: true,
            },
          });
          created.users += 1;
        } else if (user.name !== worker.name) {
          user = await tx.user.update({
            where: { id: user.id },
            data: { name: worker.name },
          });
        }

        for (const shift of worker.shifts) {
          if (shift.endsAt.getTime() >= now) continue;
          let row = await tx.workerShift.findFirst({
            where: {
              workerId: user.id,
              startsAt: shift.startsAt,
              endsAt: shift.endsAt,
              notes: { startsWith: SEED_NOTE_PREFIX },
            },
            select: { id: true },
          });
          if (!row) {
            row = await tx.workerShift.create({
              data: {
                workerId: user.id,
                roomId: pickDemoRoom(roomIds, shift.roomPick),
                shiftName: shift.shiftName,
                dayOfWeek: shift.dayOfWeek,
                startsAt: shift.startsAt,
                endsAt: shift.endsAt,
                notes: `${SEED_NOTE_PREFIX} ${shift.status}`,
              },
              select: { id: true },
            });
            created.shifts += 1;
          }

          if (shift.status !== "selesai") continue;
          for (const report of shift.reports) {
            const note = `${SEED_NOTE_PREFIX} report ${report.index}/${report.total}`;
            const reportData = {
              roomId: pickDemoRoom(roomIds, report.roomPick),
              cleanlinessStatus: report.cleanlinessStatus,
              furnitureStatus: report.furnitureStatus,
              outletsStatus: report.outletsStatus,
              acStatus: report.acStatus,
              plantsStatus: report.plantsStatus,
              isCompliant: report.isCompliant,
              validationStatus: report.validationStatus,
              validationReason: report.validationReason,
              photoUrl: report.photoUrl,
              viaManual: report.viaManual,
              aiStatus: report.aiStatus,
              aiProbMessy: report.probMessy,
              aiModelName: MODEL_NAME,
              createdAt: report.createdAt,
            };
            const exists = await tx.monitoringReport.findFirst({
              where: { workerId: user.id, shiftId: row.id, notes: note },
              select: { id: true },
            });
            if (exists) {
              await tx.monitoringReport.update({
                where: { id: exists.id },
                data: reportData,
              });
              continue;
            }
            await tx.monitoringReport.create({
              data: {
                workerId: user.id,
                shiftId: row.id,
                notes: note,
                ...reportData,
              },
            });
            created.reports += 1;
          }
        }
      }
      return created;
    },
    { timeout: 120000, maxWait: 10000 },
  );
}

async function fkReferences(
  tx: Prisma.TransactionClient,
  table: string,
  column: string,
  ids: string[],
) {
  const safeTable = table
    .split(".")
    .map((part) => `"${part.replace(/"/g, "")}"`)
    .join(".");
  const safeColumn = `"${column.replace(/"/g, "")}"`;
  const rows = await tx.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int AS n FROM ${safeTable} WHERE ${safeColumn} = ANY($1::text[])`,
    ids,
  );
  return Number(rows[0]?.n ?? 0);
}

async function resetSeed(db: PrismaClient) {
  const users = await db.user.findMany({
    where: {
      email: { startsWith: "seed-worker-", endsWith: `@${SEED_EMAIL_DOMAIN}` },
    },
    select: { id: true, email: true },
  });
  const userIds = users.map((user) => user.id);

  // Catalog-driven FK map to User (child table + column).
  const fkRows = await db.$queryRaw<
    { child_table: string; column_name: string }[]
  >`
    SELECT c.conrelid::regclass::text AS child_table, a.attname AS column_name
    FROM pg_constraint c
    JOIN pg_attribute a
      ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.contype = 'f' AND c.confrelid = '"User"'::regclass
  `;

  return db.$transaction(
    async (tx) => {
      const reportWhere = {
        workerId: { in: userIds },
        notes: { startsWith: `${SEED_NOTE_PREFIX} report` },
      };
      const shiftWhere = {
        workerId: { in: userIds },
        notes: { startsWith: SEED_NOTE_PREFIX },
      };
      const selectedReports = userIds.length
        ? await tx.monitoringReport.count({ where: reportWhere })
        : 0;
      const selectedShifts = userIds.length
        ? await tx.workerShift.count({ where: shiftWhere })
        : 0;

      const deletedReports = userIds.length
        ? (await tx.monitoringReport.deleteMany({ where: reportWhere })).count
        : 0;
      const deletedShifts = userIds.length
        ? (await tx.workerShift.deleteMany({ where: shiftWhere })).count
        : 0;

      if (deletedReports !== selectedReports) {
        throw new Error(
          `Rollback: reports deleted ${deletedReports} != selected ${selectedReports}.`,
        );
      }
      if (deletedShifts !== selectedShifts) {
        throw new Error(
          `Rollback: shifts deleted ${deletedShifts} != selected ${selectedShifts}.`,
        );
      }

      const deletable: string[] = [];
      const blocked: { email: string; refs: number }[] = [];
      for (const user of users) {
        let refs = 0;
        for (const fk of fkRows) {
          refs += await fkReferences(tx, fk.child_table, fk.column_name, [
            user.id,
          ]);
        }
        if (refs > 0) blocked.push({ email: user.email ?? user.id, refs });
        else deletable.push(user.id);
      }

      const selectedUsers = deletable.length;
      const deletedUsers = deletable.length
        ? (await tx.user.deleteMany({ where: { id: { in: deletable } } })).count
        : 0;
      if (deletedUsers !== selectedUsers) {
        throw new Error(
          `Rollback: users deleted ${deletedUsers} != selected ${selectedUsers}.`,
        );
      }

      return {
        selected: {
          reports: selectedReports,
          shifts: selectedShifts,
          users: selectedUsers,
        },
        deleted: {
          reports: deletedReports,
          shifts: deletedShifts,
          users: deletedUsers,
        },
        blocked,
      };
    },
    { timeout: 120000, maxWait: 10000 },
  );
}

async function main() {
  loadEnv();
  const { database } = guardDatabase();
  const args = new Set(process.argv.slice(2));
  const mode: Mode = args.has("--reset")
    ? "reset"
    : args.has("--dry-run")
      ? "dry-run"
      : "apply";

  const { db } = await import("../src/lib/db");
  const plan = buildPlan();
  const totals = planTotals(plan);

  console.log(`[seed-worker] db=${database} mode=${mode}`);
  console.log(`[seed-worker] plan:`, totals);

  if (mode === "reset") {
    const result = await resetSeed(db);
    console.log("[seed-worker] reset result:", result);
    return;
  }

  const existing = await countExisting(db, plan);
  console.log("[seed-worker] existing:", existing);

  if (mode === "dry-run") {
    console.log("[seed-worker] dry-run only; no writes performed.");
    return;
  }

  const created = await applySeed(db, plan);
  console.log("[seed-worker] created this run:", created);
}

main().catch((error) => {
  console.error(
    "[seed-worker] failed:",
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
