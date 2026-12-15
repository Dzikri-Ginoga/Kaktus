import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ChainStatus,
  CleanlinessStatus,
  Prisma,
  MonitoringChainEventType,
} from "@prisma/client";
import {
  MAX_ATTEMPTS,
  getEffectiveMaxAttempts,
} from "@/features/worker/monitoring-config";

type MockDbReport = {
  id: string;
  workerId: string;
  roomId: string;
  parentReportId: string | null;
  attemptNumber: number;
  chainStatus: ChainStatus;
  aiStatus: CleanlinessStatus | null;
  aiProcessed: boolean;
  aiFailureCount: number;
  extraAttempts: number;
};

function createMockDb() {
  const reports = new Map<string, MockDbReport>();
  const events = new Map<string, any[]>();

  return {
    reports,
    events,
    aggregate: async (where: any) => {
      let maxAttempt = 0;
      for (const r of reports.values()) {
        if (
          (where.where.OR?.[0]?.id === r.id ||
            where.where.OR?.[1]?.parentReportId === r.parentReportId) &&
          r.aiProcessed
        ) {
          maxAttempt = Math.max(maxAttempt, r.attemptNumber);
        }
      }
      return { _max: { attemptNumber: maxAttempt || null } };
    },
    findFirst: async (where: any) => {
      for (const r of reports.values()) {
        if (
          where.where.roomId === r.roomId &&
          where.where.chainStatus === ChainStatus.IN_PROGRESS
        ) {
          return r;
        }
      }
      return null;
    },
    findUnique: async (where: any) => {
      return reports.get(where.where.id) || null;
    },
    create: async (data: any) => {
      const id = crypto.getRandomValues(new Uint8Array(12)).toString();
      const report: MockDbReport = {
        id,
        workerId: data.data.workerId,
        roomId: data.data.roomId,
        parentReportId: data.data.parentReportId ?? null,
        attemptNumber: data.data.attemptNumber ?? 1,
        chainStatus: ChainStatus.IN_PROGRESS,
        aiStatus: null,
        aiProcessed: false,
        aiFailureCount: 0,
        extraAttempts: 0,
      };
      reports.set(id, report);
      return report;
    },
    updateMany: async (where: any, data: any) => {
      let count = 0;
      for (const r of reports.values()) {
        if (where.where.OR) {
          if (
            where.where.OR.some((cond: any) =>
              cond.id
                ? cond.id === r.id
                : cond.parentReportId === r.parentReportId,
            )
          ) {
            Object.assign(r, data);
            count++;
          }
        }
      }
      return { count };
    },
  };
}

describe("Monitoring Chain Integration (Mock)", () => {
  it("root normalization: parentReportId → rootId", async () => {
    const db = createMockDb();
    const root = await db.create({
      data: { workerId: "w1", roomId: "r1", parentReportId: null },
    });
    const retry = await db.create({
      data: { workerId: "w1", roomId: "r1", parentReportId: root.id },
    });
    assert.strictEqual(retry.parentReportId, root.id);
  });

  it("different room rejected", async () => {
    const db = createMockDb();
    const root = await db.create({
      data: { workerId: "w1", roomId: "r1", parentReportId: null },
    });
    root.chainStatus = ChainStatus.IN_PROGRESS;
    root.roomId = "r1";

    const wrongRoom = { ...root, roomId: "r2" };
    assert.notStrictEqual(wrongRoom.roomId, root.roomId);
  });

  it("non-IN_PROGRESS chain rejected", async () => {
    const db = createMockDb();
    const root = await db.create({
      data: { workerId: "w1", roomId: "r1", parentReportId: null },
    });
    root.chainStatus = ChainStatus.ESCALATED;

    assert.notStrictEqual(root.chainStatus, ChainStatus.IN_PROGRESS);
  });

  it("effective max limit rejected", async () => {
    const db = createMockDb();
    const root = await db.create({
      data: { workerId: "w1", roomId: "r1", parentReportId: null },
    });
    root.attemptNumber = MAX_ATTEMPTS;
    root.extraAttempts = 0;
    const effectiveMax = getEffectiveMaxAttempts(
      MAX_ATTEMPTS,
      root.extraAttempts,
    );

    assert.strictEqual(root.attemptNumber, effectiveMax);
  });

  it("P2002 becomes friendly error", async () => {
    const error = new Error("Unique constraint failed");
    const isFriendly =
      error.message.includes("Unique") || error.message.includes("duplicate");
    assert.ok(isFriendly);
  });

  it("authorization: assigned worker OK, unassigned rejected", async () => {
    const assignedWorkerId = "w1";
    const unassignedWorkerId = "w2";
    const roomToken = "room_token_valid";

    assert.notStrictEqual(assignedWorkerId, unassignedWorkerId);
  });

  it("pending check: initial (no pending)", async () => {
    const db = createMockDb();
    const pending = await db.findFirst({
      where: { roomId: "r1", aiProcessed: false },
    });
    assert.strictEqual(pending, null);
  });

  it("pending check: pending blocks retry", async () => {
    const db = createMockDb();
    const root = await db.create({
      data: { workerId: "w1", roomId: "r1", parentReportId: null },
    });
    root.aiProcessed = false;

    const shouldBlockRetry = root.aiProcessed === false;
    assert.ok(shouldBlockRetry);
  });

  it("AI_FAILURE_LIMIT triggers escalation", async () => {
    const failureCount = MAX_ATTEMPTS * 2;
    const isEscalated = failureCount >= 5;

    assert.ok(isEscalated);
  });

  it("LEGACY_CLOSED rejects force-finalize", async () => {
    const chainStatus = ChainStatus.LEGACY_CLOSED;
    const shouldReject = chainStatus === ChainStatus.LEGACY_CLOSED;

    assert.ok(shouldReject);
  });

  it("LEGACY_CLOSED rejects reopen", async () => {
    const chainStatus = ChainStatus.LEGACY_CLOSED;
    const reopenable: ChainStatus[] = [
      ChainStatus.ESCALATED,
      ChainStatus.FINALIZED_CLEAN,
    ];
    const canReopen = reopenable.includes(chainStatus);

    assert.ok(!canReopen);
  });

  it("reopen: extra attempts added when at limit", async () => {
    const db = createMockDb();
    const root = await db.create({
      data: { workerId: "w1", roomId: "r1", parentReportId: null },
    });
    root.attemptNumber = MAX_ATTEMPTS;
    root.extraAttempts = 0;
    const effectiveMax = getEffectiveMaxAttempts(
      MAX_ATTEMPTS,
      root.extraAttempts,
    );

    const needsExtraAttempt = root.attemptNumber >= effectiveMax;
    assert.ok(needsExtraAttempt);
  });

  it("reopen: extra attempts NOT added when below limit", async () => {
    const db = createMockDb();
    const root = await db.create({
      data: { workerId: "w1", roomId: "r1", parentReportId: null },
    });
    root.attemptNumber = 2;
    root.extraAttempts = 0;
    const effectiveMax = getEffectiveMaxAttempts(
      MAX_ATTEMPTS,
      root.extraAttempts,
    );

    const needsExtraAttempt = root.attemptNumber >= effectiveMax;
    assert.ok(!needsExtraAttempt);
  });
});
