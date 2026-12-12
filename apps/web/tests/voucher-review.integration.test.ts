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
        userId: "member-test",
        tierId: null,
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

test("approval issues voucher to member while rejection writes audit fields only", async () => {
  const approvedFixture = fixture("APPROVED");
  const approvedResult = await reviewVoucherRecommendation(
    approvedFixture.input,
    "admin-test",
    approvedFixture.store,
  );
  assert.equal(approvedResult.success, true);
  assert.ok(
    "issuedVoucherCode" in approvedResult &&
      typeof approvedResult.issuedVoucherCode === "string" &&
      approvedResult.issuedVoucherCode.startsWith("KAI-"),
  );
  assert.equal(approvedFixture.updates.length, 1);
  const approvedData = approvedFixture.updates[0].data;
  assert.equal(approvedData.status, "APPROVED");
  assert.equal(approvedData.reviewedById, "admin-test");
  assert.ok(approvedData.reviewedAt instanceof Date);
  const issuedVoucher = approvedData.issuedVoucher as Record<string, unknown>;
  assert.ok(issuedVoucher);
  assert.equal(issuedVoucher.userId, "member-test");
  assert.equal(issuedVoucher.voucherTitle, "Voucher kopi");
  assert.equal(issuedVoucher.discountAmount, 10000);
  assert.equal(issuedVoucher.validityDays, 14);
  assert.equal(issuedVoucher.code, approvedResult.issuedVoucherCode);
  assert.ok(issuedVoucher.expiresAt instanceof Date);

  const rejectedFixture = fixture("REJECTED");
  const rejectedResult = await reviewVoucherRecommendation(
    rejectedFixture.input,
    "admin-test",
    rejectedFixture.store,
  );
  assert.deepEqual(rejectedResult, { success: true });
  assert.equal(rejectedFixture.updates.length, 1);
  const rejectedData = rejectedFixture.updates[0].data;
  assert.equal(rejectedData.status, "REJECTED");
  assert.equal(rejectedData.reviewedById, "admin-test");
  assert.ok(rejectedData.reviewedAt instanceof Date);
  assert.equal("issuedVoucher" in rejectedData, false);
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
