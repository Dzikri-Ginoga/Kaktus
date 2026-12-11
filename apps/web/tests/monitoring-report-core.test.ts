import "./helpers/test-env";
import assert from "node:assert/strict";
import test, { before } from "node:test";
import { createMonitoringReportCore } from "../src/features/worker/actions/worker-actions";
import { db } from "../src/lib/db";
import { truncateAll } from "./helpers/test-env";

before(truncateAll);

const input = {
  roomToken: "monitoring-room-token",
  cleanlinessStatus: "bersih" as const,
  furnitureStatus: "rapi" as const,
  outletsStatus: "normal" as const,
  acStatus: "dingin" as const,
  plantsStatus: "segar" as const,
  notes: undefined,
  viaManual: false,
};

test("monitoring core rejects submit without photo before report.create", async () => {
  const result = await createMonitoringReportCore(
    { ...input, beforePhotoUrl: null, afterPhotoUrl: null },
    "worker-test-no-photo",
    db,
  );
  assert.equal(result.success, false);
  if (!result.success) assert.match(result.error, /foto.*wajib/i);
});

test("monitoring core rejects photo owned by another user before report.create", async () => {
  const result = await createMonitoringReportCore(
    {
      ...input,
      beforePhotoUrl: "sb:monitoring/another-worker/photo.jpg",
      afterPhotoUrl: null,
    },
    "worker-test-owner",
    db,
  );
  assert.equal(result.success, false);
  if (!result.success) assert.match(result.error, /bukan milik|tidak valid/i);
});
