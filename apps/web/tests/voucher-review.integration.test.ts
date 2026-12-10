import assert from "node:assert/strict";
import test from "node:test";
import { reviewVoucherRecommendation } from "../src/features/admin/services/voucher-review";

const offer = {
  type: "discount",
  percent: 10,
  maxAmount: 10000,
  validityDays: 14,
  nonCombinable: true,
};

function fixture(status: "APPROVED" | "REJECTED") {
  const updates: { id: string; data: Record<string, unknown> }[] = [];
  const input = {
    recommendationId: "recommendation-test",
    decision: status,
    voucherTitle: "Voucher kopi",
    recommendation: "Diskon kopi berikutnya",
    discountPercent: 10,
    discountAmount: 10000,
    validityDays: 14,
    benefitType: "discount" as const,
    reason: "",
  };
  return {
    updates,
    input,
    store: {
      find: async (id: string) => ({
        id,
        status: "PENDING",
        predictedBehavior: JSON.stringify({ reason: "model reason", offer }),
      }),
      update: async (id: string, data: Record<string, unknown>) => {
        updates.push({ id, data });
      },
    },
  };
}

test("rejects edit values outside server-side limits", async () => {
  const f = fixture("APPROVED");
  const invalid = [
    { ...f.input, discountPercent: 20.01 },
    { ...f.input, discountAmount: 25001 },
    { ...f.input, validityDays: 6 },
    { ...f.input, validityDays: 31 },
    { ...f.input, discountPercent: 11 },
  ];
  for (const input of invalid) {
    const result = await reviewVoucherRecommendation(
      input,
      "admin-test",
      f.store,
    );
    assert.equal(result.success, false);
    assert.ok("error" in result && result.error.length > 0);
  }
  assert.equal(f.updates.length, 0);
});

test("approval and rejection write review audit fields only, never issue voucher", async () => {
  for (const status of ["APPROVED", "REJECTED"] as const) {
    const f = fixture(status);
    const result = await reviewVoucherRecommendation(
      f.input,
      "admin-test",
      f.store,
    );
    assert.deepEqual(result, { success: true });
    assert.equal(f.updates.length, 1);
    const { data } = f.updates[0];
    assert.equal(data.status, status);
    assert.equal(data.reviewedById, "admin-test");
    assert.ok(data.reviewedAt instanceof Date);
    assert.equal("redemptionId" in data, false);
    assert.equal("tierId" in data, false);
    assert.equal("code" in data, false);
  }
});

test("requires a documented reason when raising recommended discount", async () => {
  const f = fixture("APPROVED");
  const result = await reviewVoucherRecommendation(
    { ...f.input, discountPercent: 12 },
    "admin-test",
    f.store,
  );
  assert.equal(result.success, false);
  assert.ok("error" in result && /alasan wajib/i.test(result.error));
  assert.equal(f.updates.length, 0);
});
