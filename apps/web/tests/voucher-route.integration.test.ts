import assert from "node:assert/strict";
import test from "node:test";
import { createVoucherPredictionHandler } from "../src/features/admin/services/voucher-prediction";

type FixtureSale = {
  id: string;
  memberId: string;
  total: number;
  saleCount: number;
  items: {
    itemName: string;
    quantity: number;
    menuItem: { category: string };
  }[];
};

function makeHarness(sales: FixtureSale[]) {
  const recommendations: Record<string, unknown>[] = [];
  const active = new Set<string>();
  const now = new Date();
  let predictions = 0;
  const handler = createVoucherPredictionHandler({
    getSession: async () => ({ user: { id: "admin-test", role: "ADMIN" } }),
    store: {
      findSales: async () =>
        sales.map(({ saleCount: _saleCount, ...sale }) => sale),
      countSales: async (memberId) =>
        sales.find((sale) => sale.memberId === memberId)?.saleCount ?? 0,
      hasActiveRecommendation: async (memberId) => active.has(memberId),
      getLastVoucher: async () => null,
      createRecommendation: async (record) => {
        recommendations.push(record);
        active.add(record.userId);
      },
    },
    requestPrediction: async () => {
      predictions += 1;
      return Response.json({
        cluster_id: 3,
        segment_name: "Coffee Solo / Purist",
        confidence: 0.91,
        voucher_title: "Voucher Retensi Kopi",
        recommendation: "Diskon kopi berikutnya",
        reason: "Sering memesan kopi.",
      });
    },
    serviceUrl: "http://mock-ai",
    apiKey: "test-only",
  });
  return {
    handler,
    recommendations,
    get predictions() {
      return predictions;
    },
  };
}

function salesForCounts(counts: number[]): FixtureSale[] {
  return counts.map((saleCount, index) => ({
    id: `sale-${index}`,
    memberId: `member-${index}`,
    total: 12000,
    saleCount,
    items: [
      { itemName: "Espresso", quantity: 1, menuItem: { category: "CLASSIC" } },
    ],
  }));
}

test("rejects route request without admin session", async () => {
  const handler = createVoucherPredictionHandler({
    getSession: async () => null,
    store: {
      findSales: async () => [],
      countSales: async () => 0,
      hasActiveRecommendation: async () => false,
      getLastVoucher: async () => null,
      createRecommendation: async () => assert.fail("must not persist"),
    },
    requestPrediction: async () => assert.fail("must not call AI"),
    serviceUrl: "http://mock-ai",
    apiKey: "test-only",
  });
  const response = await handler();
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "Akses admin diperlukan.");
});

test("batch persists PENDING and CONTROL rows, applies threshold sources, and skips same members on rerun", async () => {
  const harness = makeHarness(
    salesForCounts(
      Array.from({ length: 20 }, (_, index) =>
        index < 4 ? 2 : index < 8 ? 3 : index < 12 ? 9 : 10,
      ),
    ),
  );
  const first = await harness.handler();
  const body = await first.json();
  assert.equal(first.status, 200);
  assert.equal(body.processed, 16);
  assert.equal(body.control, 4);
  assert.equal(harness.recommendations.length, 20);
  const controls = harness.recommendations.filter(
    (row) => row.status === "CONTROL",
  );
  assert.equal(controls.length, 4);
  assert.ok(
    controls.every(
      (row) =>
        row.isControlGroup === true &&
        !JSON.parse(String(row.predictedBehavior)).voucherTitle,
    ),
  );
  const pending = harness.recommendations.filter(
    (row) => row.status === "PENDING",
  );
  assert.ok(pending.every((row) => row.isControlGroup === false));
  assert.ok(
    pending.every((row) =>
      ["Model", "Aturan"].includes(
        JSON.parse(String(row.predictedBehavior)).segmentSource,
      ),
    ),
  );
  for (const row of pending) {
    const policy = JSON.parse(String(row.predictedBehavior));
    if (row.userId === "member-0") assert.equal(policy.segmentSource, "Aturan");
    if (row.userId === "member-5" || row.userId === "member-9")
      assert.equal(policy.segmentSource, "Model");
    if (row.userId === "member-17")
      assert.equal(policy.segmentSource, "Aturan");
  }
  const beforeSecondRun = harness.recommendations.length;
  const second = await harness.handler();
  assert.equal((await second.json()).processed, 0);
  assert.equal(harness.recommendations.length, beforeSecondRun);
  assert.equal(harness.predictions, 16);
});

test(
  "real AI outage returns friendly proxy error",
  { skip: process.env.TEST_REAL_AI_OUTAGE !== "1" },
  async () => {
    const handler = createVoucherPredictionHandler({
      getSession: async () => ({ user: { id: "admin-test", role: "ADMIN" } }),
      store: {
        findSales: async () => salesForCounts([3]),
        countSales: async () => 3,
        hasActiveRecommendation: async () => false,
        getLastVoucher: async () => null,
        createRecommendation: async () => assert.fail("must not persist"),
      },
      requestPrediction: fetch,
      serviceUrl: "http://127.0.0.1:8000",
      apiKey: "test-only",
    });
    const response = await handler();
    const text = await response.text();
    assert.equal(response.status, 502);
    assert.match(text, /Prediksi gagal; proses dihentikan/i);
    assert.doesNotMatch(text, /ECONNREFUSED|fetch failed|stacktrace/i);
  },
);

test("stores unknown model labels as manual review without voucher", async () => {
  const recommendations: Record<string, unknown>[] = [];
  const handler = createVoucherPredictionHandler({
    getSession: async () => ({ user: { id: "admin-test", role: "ADMIN" } }),
    store: {
      findSales: async () => salesForCounts([3]),
      countSales: async () => 3,
      hasActiveRecommendation: async () => false,
      getLastVoucher: async () => null,
      createRecommendation: async (record) => {
        recommendations.push(record);
      },
    },
    requestPrediction: async () =>
      Response.json({
        cluster_id: 88,
        segment_name: "AT_RISK_CHURN",
        confidence: 0.42,
        voucher_title: "Demo voucher",
        recommendation: "Demo recommendation",
        reason: "Demo reason",
      }),
    serviceUrl: "http://mock-ai",
    apiKey: "test-only",
  });
  const response = await handler();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).manualReview, 1);
  assert.equal(recommendations.length, 1);
  const behavior = JSON.parse(String(recommendations[0].predictedBehavior));
  assert.equal(behavior.requiresManualReview, true);
  assert.equal(behavior.modelSegment, "AT_RISK_CHURN");
  assert.equal(behavior.voucherTitle, undefined);
  assert.equal(recommendations[0].status, "PENDING");
});

test("maps AI 503 to friendly message without upstream details", async () => {
  const harness = makeHarness(salesForCounts([3]));
  const handler = createVoucherPredictionHandler({
    getSession: async () => ({ user: { id: "admin-test", role: "ADMIN" } }),
    store: {
      findSales: async () => salesForCounts([3]),
      countSales: async () => 3,
      hasActiveRecommendation: async () => false,
      getLastVoucher: async () => null,
      createRecommendation: async () => assert.fail("must not persist"),
    },
    requestPrediction: async () =>
      new Response("stacktrace internal detail", { status: 503 }),
    serviceUrl: "http://mock-ai",
    apiKey: "test-only",
  });
  const response = await handler();
  const text = await response.text();
  const body = JSON.parse(text);
  assert.equal(response.status, 503);
  assert.match(body.error, /tidak tersedia/i);
  assert.doesNotMatch(text, /stacktrace|internal detail/i);
});
