import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ChainStatus, CleanlinessStatus } from "@prisma/client";
import { inferImageMimeType } from "@/lib/supabase-storage";
import {
  createMonitoringReportCore,
  discardPendingMonitoringReportCore,
} from "@/features/worker/actions/worker-actions";

type StoredReport = {
  id: string;
  workerId: string;
  roomId: string;
  parentReportId: string | null;
  attemptNumber: number;
  chainStatus: ChainStatus;
  aiProcessed: boolean;
  aiFailureCount: number;
  extraAttempts: number;
  photoUrl: string | null;
  afterPhotoUrl: string | null;
  aiStatus: CleanlinessStatus | null;
  aiProbMessy: number | null;
  aiModelName: string | null;
  retryReason: string | null;
  escalationReason: string | null;
  finalizedAt: Date | null;
};

function createFakeClient(initialReports: StoredReport[] = []) {
  const reports = new Map<string, StoredReport>(
    initialReports.map((r) => [r.id, { ...r }]),
  );
  let seq = 1;

  const matchesWhere = (r: StoredReport, where: Record<string, unknown>) => {
    for (const [key, val] of Object.entries(where)) {
      if (key === "OR" && Array.isArray(val)) {
        const matched = val.some((sub) =>
          matchesWhere(r, sub as Record<string, unknown>),
        );
        if (!matched) return false;
        continue;
      }
      if ((r as Record<string, unknown>)[key] !== val) return false;
    }
    return true;
  };

  const txClient = {
    room: {
      findFirst: async () => ({ id: "room-1", name: "Meeting Room A" }),
    },
    workerShift: {
      findMany: async () => [],
    },
    monitoringReport: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        for (const r of reports.values()) {
          if (matchesWhere(r, where)) return { ...r };
        }
        return null;
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        const r = reports.get(where.id);
        return r ? { ...r } : null;
      },
      aggregate: async ({ where }: { where: Record<string, unknown> }) => {
        let max: number | null = null;
        for (const r of reports.values()) {
          if (matchesWhere(r, where)) {
            max =
              max === null ? r.attemptNumber : Math.max(max, r.attemptNumber);
          }
        }
        return { _max: { attemptNumber: max } };
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const id = `rep-${seq++}`;
        const created: StoredReport = {
          id,
          workerId: String(data.workerId),
          roomId: String(data.roomId),
          parentReportId: (data.parentReportId as string | null) ?? null,
          attemptNumber: Number(data.attemptNumber ?? 1),
          chainStatus: ChainStatus.IN_PROGRESS,
          aiProcessed: false,
          aiFailureCount: 0,
          extraAttempts: 0,
          photoUrl: (data.photoUrl as string | null) ?? null,
          afterPhotoUrl: (data.afterPhotoUrl as string | null) ?? null,
          aiStatus: null,
          aiProbMessy: null,
          aiModelName: null,
          retryReason: null,
          escalationReason: null,
          finalizedAt: null,
        };
        reports.set(id, created);
        return { ...created };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const existing = reports.get(where.id);
        if (!existing) throw new Error("Not found");
        const next = { ...existing };
        for (const [k, v] of Object.entries(data)) {
          if (
            k === "aiFailureCount" &&
            typeof v === "object" &&
            v !== null &&
            "increment" in v
          ) {
            next.aiFailureCount += Number(
              (v as { increment: number }).increment,
            );
          } else {
            (next as Record<string, unknown>)[k] = v;
          }
        }
        reports.set(where.id, next);
        return { ...next };
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        let count = 0;
        for (const [id, r] of reports.entries()) {
          if (matchesWhere(r, where)) {
            reports.set(id, { ...r, ...data } as StoredReport);
            count++;
          }
        }
        return { count };
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const existing = reports.get(where.id);
        reports.delete(where.id);
        return existing;
      },
    },
  };

  const client = {
    ...txClient,
    $transaction: async <T>(fn: (tx: typeof txClient) => Promise<T>) =>
      fn(txClient),
  };

  return { client, reports };
}

const baseInput = {
  roomToken: "valid-room-token-1234",
  cleanlinessStatus: "bersih" as const,
  furnitureStatus: "rapi" as const,
  outletsStatus: "normal" as const,
  acStatus: "dingin" as const,
  plantsStatus: "segar" as const,
  beforePhotoUrl: null,
  afterPhotoUrl: "sb:monitoring/worker-1/sha-abc-photo.jpg",
  viaManual: false,
};

describe("Monitoring upload & AI recovery", () => {
  it("inferImageMimeType resolves valid MIME when Supabase returns octet-stream or empty", () => {
    assert.equal(
      inferImageMimeType("monitoring/w1/photo.jpg", "application/octet-stream"),
      "image/jpeg",
    );
    assert.equal(
      inferImageMimeType("monitoring/w1/photo.jpeg", ""),
      "image/jpeg",
    );
    assert.equal(
      inferImageMimeType("monitoring/w1/photo.png", undefined),
      "image/png",
    );
    assert.equal(
      inferImageMimeType(
        "monitoring/w1/photo.webp",
        "application/octet-stream",
      ),
      "image/webp",
    );
    assert.equal(
      inferImageMimeType("monitoring/w1/photo.jpg", "image/jpg"),
      "image/jpeg",
    );
    assert.equal(
      inferImageMimeType("monitoring/w1/photo.jpg", "image/png; charset=utf-8"),
      "image/png",
    );
  });

  it("createMonitoringReportCore returns recoverable aiProcessed=false with reportId when AI fails", async () => {
    const { client } = createFakeClient();
    const res = await createMonitoringReportCore(
      baseInput,
      "worker-1",
      client as never,
      {
        aiClassifier: async () => {
          throw new Error("AI timeout");
        },
      },
    );

    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.aiProcessed, false);
      assert.equal(res.escalated, false);
      assert.equal(res.chainStatus, ChainStatus.IN_PROGRESS);
      assert.ok(res.reportId.startsWith("rep-"));
    }
  });

  it("escalated aiProcessed=false report does NOT block new monitoring submission", async () => {
    const { client } = createFakeClient([
      {
        id: "old-escalated",
        workerId: "worker-1",
        roomId: "room-1",
        parentReportId: null,
        attemptNumber: 1,
        chainStatus: ChainStatus.ESCALATED,
        aiProcessed: false,
        aiFailureCount: 5,
        extraAttempts: 0,
        photoUrl: "sb:monitoring/worker-1/old.jpg",
        afterPhotoUrl: "sb:monitoring/worker-1/old.jpg",
        aiStatus: null,
        aiProbMessy: null,
        aiModelName: null,
        retryReason: null,
        escalationReason: "AI_FAILURE_LIMIT",
        finalizedAt: null,
      },
    ]);

    const res = await createMonitoringReportCore(
      baseInput,
      "worker-1",
      client as never,
      {
        aiClassifier: async () => ({
          status: CleanlinessStatus.CLEAN,
          probMessy: 0.05,
          modelName: "efficientnetv2b0",
        }),
      },
    );

    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.aiProcessed, true);
      assert.equal(res.chainFinalized, true);
    }
  });

  it("discardPendingMonitoringReportCore deletes pending report and cleans up photo", async () => {
    const { client, reports } = createFakeClient([
      {
        id: "pending-1",
        workerId: "worker-1",
        roomId: "room-1",
        parentReportId: null,
        attemptNumber: 1,
        chainStatus: ChainStatus.IN_PROGRESS,
        aiProcessed: false,
        aiFailureCount: 1,
        extraAttempts: 0,
        photoUrl: "sb:monitoring/worker-1/pending.jpg",
        afterPhotoUrl: "sb:monitoring/worker-1/pending.jpg",
        aiStatus: null,
        aiProbMessy: null,
        aiModelName: null,
        retryReason: null,
        escalationReason: null,
        finalizedAt: null,
      },
    ]);

    const deletedRefs: string[] = [];
    const res = await discardPendingMonitoringReportCore(
      "pending-1",
      "worker-1",
      client as never,
      async (ref) => {
        deletedRefs.push(ref);
      },
    );

    assert.equal(res.success, true);
    assert.equal(reports.has("pending-1"), false);
    assert.deepEqual(deletedRefs, ["sb:monitoring/worker-1/pending.jpg"]);
  });

  it("discardPendingMonitoringReportCore rejects processed or other-worker reports", async () => {
    const { client } = createFakeClient([
      {
        id: "done-1",
        workerId: "worker-1",
        roomId: "room-1",
        parentReportId: null,
        attemptNumber: 1,
        chainStatus: ChainStatus.IN_PROGRESS,
        aiProcessed: true,
        aiFailureCount: 0,
        extraAttempts: 0,
        photoUrl: "sb:monitoring/worker-1/done.jpg",
        afterPhotoUrl: "sb:monitoring/worker-1/done.jpg",
        aiStatus: CleanlinessStatus.MESSY,
        aiProbMessy: 0.9,
        aiModelName: "efficientnetv2b0",
        retryReason: "AI_DETECTED_MESSY",
        escalationReason: null,
        finalizedAt: null,
      },
    ]);

    const wrongWorker = await discardPendingMonitoringReportCore(
      "done-1",
      "worker-2",
      client as never,
      async () => {},
    );
    assert.equal(wrongWorker.success, false);

    const alreadyProcessed = await discardPendingMonitoringReportCore(
      "done-1",
      "worker-1",
      client as never,
      async () => {},
    );
    assert.equal(alreadyProcessed.success, false);
  });
});
