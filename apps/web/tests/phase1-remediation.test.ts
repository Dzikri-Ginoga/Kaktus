import assert from "node:assert/strict";
import test from "node:test";
import { ValidationStatus } from "@prisma/client";
import { getPhoneLookupCandidates } from "../src/lib/phone";
import {
  calculateHoldExpiresAt,
  getJakartaDateCompact,
  getJakartaDayBounds,
  HOLD_DURATION_MINUTES,
} from "../src/lib/time";
import { resolveShiftValidation } from "../src/features/worker/shift-validation";

test("phone lookup candidates normalize 08, 628, +628, and formatted numbers", () => {
  const fromLocal = getPhoneLookupCandidates("08123456789");
  assert.ok(fromLocal.includes("08123456789"));
  assert.ok(fromLocal.includes("628123456789"));
  assert.ok(fromLocal.includes("+628123456789"));

  const fromIntl = getPhoneLookupCandidates("+62 812-3456-789");
  assert.ok(fromIntl.includes("08123456789"));
  assert.ok(fromIntl.includes("628123456789"));
  assert.ok(fromIntl.includes("+628123456789"));

  const from62 = getPhoneLookupCandidates("628123456789");
  assert.ok(from62.includes("08123456789"));
  assert.ok(from62.includes("+628123456789"));

  assert.deepEqual(getPhoneLookupCandidates("   "), []);
});

test("WIB receipt date and day bounds handle 00:00-06:59 WIB (previous UTC day)", () => {
  // 2026-12-10T18:30:00Z === 2026-12-11T01:30:00+07:00 (WIB)
  const utcEveningWibEarlyMorning = new Date("2026-12-10T18:30:00.000Z");
  assert.equal(getJakartaDateCompact(utcEveningWibEarlyMorning), "20261211");

  const { start, end } = getJakartaDayBounds(utcEveningWibEarlyMorning, 1);
  assert.equal(start.toISOString(), "2026-12-10T17:00:00.000Z");
  assert.equal(end.toISOString(), "2026-12-11T17:00:00.000Z");
});

test("calculateHoldExpiresAt respects dynamic duration and falls back on invalid values", () => {
  const base = new Date("2026-12-10T10:00:00.000Z");
  assert.equal(
    calculateHoldExpiresAt(base, 30).toISOString(),
    "2026-12-10T10:30:00.000Z",
  );
  assert.equal(
    calculateHoldExpiresAt(base, 0).getTime(),
    base.getTime() + HOLD_DURATION_MINUTES * 60 * 1000,
  );
  assert.equal(
    calculateHoldExpiresAt(base, -10).getTime(),
    base.getTime() + HOLD_DURATION_MINUTES * 60 * 1000,
  );
});

test("worker shift validation allows general patrol and picks active back-to-back shift", () => {
  const now = new Date("2026-12-10T06:30:00.000Z"); // 13:30 WIB

  // No shifts -> TANPA_JADWAL
  assert.equal(
    resolveShiftValidation([], "room-1", now).status,
    ValidationStatus.TANPA_JADWAL,
  );

  // Shift for different room -> BUKAN_PETUGAS
  assert.equal(
    resolveShiftValidation(
      [
        {
          id: "shift-other",
          roomId: "room-2",
          startsAt: new Date("2026-12-10T05:00:00.000Z"),
          endsAt: new Date("2026-12-10T09:00:00.000Z"),
        },
      ],
      "room-1",
      now,
    ).status,
    ValidationStatus.BUKAN_PETUGAS,
  );

  // General patrol (roomId: null) -> VALID for any active room
  const patrolResult = resolveShiftValidation(
    [
      {
        id: "shift-patrol",
        roomId: null,
        startsAt: new Date("2026-12-10T05:00:00.000Z"),
        endsAt: new Date("2026-12-10T09:00:00.000Z"),
      },
    ],
    "room-1",
    now,
  );
  assert.equal(patrolResult.status, ValidationStatus.VALID);
  assert.equal(patrolResult.shift?.id, "shift-patrol");

  // Back-to-back shifts: first shift ended at 06:00Z, second shift active 06:00Z-10:00Z -> VALID & picks second shift
  const backToBackResult = resolveShiftValidation(
    [
      {
        id: "shift-morning",
        roomId: "room-1",
        startsAt: new Date("2026-12-10T02:00:00.000Z"),
        endsAt: new Date("2026-12-10T06:00:00.000Z"),
      },
      {
        id: "shift-afternoon",
        roomId: "room-1",
        startsAt: new Date("2026-12-10T06:00:00.000Z"),
        endsAt: new Date("2026-12-10T10:00:00.000Z"),
      },
    ],
    "room-1",
    now,
  );
  assert.equal(backToBackResult.status, ValidationStatus.VALID);
  assert.equal(backToBackResult.shift?.id, "shift-afternoon");

  // Matching room shift nearby but not active at now -> DI_LUAR_JAM
  const outsideResult = resolveShiftValidation(
    [
      {
        id: "shift-upcoming",
        roomId: "room-1",
        startsAt: new Date("2026-12-10T07:00:00.000Z"),
        endsAt: new Date("2026-12-10T11:00:00.000Z"),
      },
    ],
    "room-1",
    now,
  );
  assert.equal(outsideResult.status, ValidationStatus.DI_LUAR_JAM);
  assert.equal(outsideResult.shift?.id, "shift-upcoming");
});
