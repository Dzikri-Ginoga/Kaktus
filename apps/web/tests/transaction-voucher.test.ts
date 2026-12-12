import assert from "node:assert/strict";
import test from "node:test";
import {
  assignControlGroup,
  countSaleItems,
  transactionVoucherConfig,
  getSegmentSource,
  isEligibleForVoucherBatch,
  mapDatabaseCategory,
  mapItemCategory,
  mapSaleItemCategory,
  resolveVoucherPolicy,
  selectVoucherBatch,
  validateDiscountOffer,
  validateVoucherEdit,
} from "../src/features/admin/config/transaction-voucher";

test("POS category proposal keys are unique", () => {
  const keys = transactionVoucherConfig.categoryProposals.map(
    (proposal) => `${proposal.itemName}-${proposal.field}`,
  );
  assert.equal(new Set(keys).size, keys.length);
});

test("maps known item labels and counts unmapped quantity as lain", () => {
  assert.equal(mapItemCategory("Iced Latte"), "n_kopi");
  assert.equal(mapItemCategory("Matcha Tea"), "n_non_kopi");
  assert.equal(mapItemCategory("Nasi Ayam"), "n_makanan_berat");
  assert.equal(mapItemCategory("Unknown Menu"), "lain");
  assert.equal(mapDatabaseCategory("RAMEN"), "n_makanan_berat");
  assert.equal(mapDatabaseCategory("EXTRAS"), "lain");
  assert.equal(mapDatabaseCategory("UNKNOWN_CATEGORY"), "lain");
  assert.equal(
    mapSaleItemCategory({ itemName: "Rice", category: "EXTRAS" }),
    "lain",
  );
  assert.equal(
    mapSaleItemCategory({
      itemName: "Green Tea",
      category: "UNKNOWN_CATEGORY",
    }),
    "n_non_kopi",
  );
  const counts = countSaleItems([
    { itemName: "Iced Latte", quantity: 2 },
    { itemName: "Mystery", quantity: 1 },
  ]);
  assert.deepEqual(counts.counts, {
    n_kopi: 2,
    n_non_kopi: 0,
    n_makanan_berat: 0,
    n_snack: 0,
    lain: 1,
  });
  assert.equal(counts.totalQuantity, 3);
  assert.ok(Math.abs(counts.unclassifiedPercent - 100 / 3) < 1e-10);
});

test("resolves only matching model segment IDs to configured policies", () => {
  const heavyMealOffer = resolveVoucherPolicy({
    saleCount: 5,
    clusterId: 2,
    segmentName: "Heavy Meal (Makan Berat)",
  })?.offer;
  assert.equal(
    heavyMealOffer && "maxAmount" in heavyMealOffer
      ? heavyMealOffer.maxAmount
      : undefined,
    15000,
  );
  const groupOffer = resolveVoucherPolicy({
    saleCount: 5,
    clusterId: 4,
    segmentName: "Group / Meeting Order",
  })?.offer;
  assert.equal(
    groupOffer && "minimumBookingHours" in groupOffer
      ? groupOffer.minimumBookingHours
      : undefined,
    2,
  );
  assert.equal(
    resolveVoucherPolicy({
      saleCount: 2,
      clusterId: 4,
      segmentName: "Group / Meeting Order",
    })?.name,
    "Jarang / baru",
  );
  assert.equal(
    resolveVoucherPolicy({
      saleCount: 10,
      clusterId: 1,
      segmentName: "Non-Coffee Drinker",
    })?.offer.type,
    "non-discount",
  );
  assert.equal(
    resolveVoucherPolicy({
      saleCount: 5,
      clusterId: 1,
      segmentName: "Group / Meeting Order",
    }),
    null,
  );
  assert.equal(
    resolveVoucherPolicy({
      saleCount: 99,
      clusterId: 99,
      segmentName: "Unknown segment",
    }),
    null,
  );
});

test("rejects zero-value discount benefits with the server message", () => {
  assert.equal(
    validateDiscountOffer({
      benefitType: "discount",
      discountPercent: 0,
      discountAmount: 10000,
    }),
    "Diskon wajib lebih dari 0%.",
  );
  assert.equal(
    validateDiscountOffer({
      benefitType: "discount",
      discountPercent: 10,
      discountAmount: 0,
    }),
    "Maksimal nominal diskon wajib lebih dari Rp0.",
  );
  assert.equal(
    validateDiscountOffer({
      benefitType: "free-extra-hour",
      discountPercent: 0,
      discountAmount: 0,
    }),
    null,
  );
});

test("applies rare/new and loyal thresholds at 2, 3, 9, and 10 sales", () => {
  assert.equal(
    resolveVoucherPolicy({
      saleCount: 2,
      clusterId: 3,
      segmentName: "Coffee Solo / Purist",
    })?.name,
    "Jarang / baru",
  );
  assert.equal(
    resolveVoucherPolicy({
      saleCount: 3,
      clusterId: 3,
      segmentName: "Coffee Solo / Purist",
    })?.name,
    "Penikmat Kopi",
  );
  assert.equal(
    resolveVoucherPolicy({
      saleCount: 9,
      clusterId: 3,
      segmentName: "Coffee Solo / Purist",
    })?.name,
    "Penikmat Kopi",
  );
  assert.equal(
    resolveVoucherPolicy({
      saleCount: 10,
      clusterId: 3,
      segmentName: "Coffee Solo / Purist",
    })?.name,
    "Loyal",
  );
  assert.equal(getSegmentSource("Jarang / baru"), "Aturan");
  assert.equal(getSegmentSource("Loyal"), "Aturan");
  assert.equal(getSegmentSource("Coffee Solo / Purist"), "Model");
});

test("assigns a fixed 20 percent control cohort", () => {
  const members = Array.from({ length: 20 }, (_, index) => `member-${index}`);
  const control = assignControlGroup(members);
  assert.equal(control.size, 4);
  assert.deepEqual(control, assignControlGroup([...members].reverse()));
});

test("caps batches at 100 members and selects 20 percent as control", () => {
  const members = Array.from({ length: 120 }, (_, index) => ({
    memberId: `member-${index}`,
  }));
  const batch = selectVoucherBatch(members);
  assert.equal(batch.selected.length, 100);
  assert.equal(batch.controlMembers.size, 20);
});

test("enforces batch transaction count, pending recommendation, and voucher cooldown", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const eligible = {
    saleCount: 2,
    hasActiveRecommendation: false,
    lastVoucherAt: null,
    now,
  };
  assert.equal(isEligibleForVoucherBatch(eligible), true);
  assert.equal(isEligibleForVoucherBatch({ ...eligible, saleCount: 1 }), false);
  assert.equal(
    isEligibleForVoucherBatch({ ...eligible, hasActiveRecommendation: true }),
    false,
  );
  assert.equal(
    isEligibleForVoucherBatch({
      ...eligible,
      lastVoucherAt: new Date("2026-05-15T00:00:00Z"),
    }),
    false,
  );
  assert.equal(
    isEligibleForVoucherBatch({
      ...eligible,
      lastVoucherAt: new Date("2026-05-01T00:00:00Z"),
    }),
    true,
  );
});

test("validates voucher ceilings and requires reason for increased benefit", () => {
  const base = {
    discountPercent: 10,
    discountAmount: 10000,
    validityDays: 14,
    recommendedDiscountPercent: 10,
    recommendedDiscountAmount: 10000,
    recommendedValidityDays: 14,
    reason: "",
    nonCombinable: true,
  };
  assert.equal(validateVoucherEdit(base), null);
  assert.match(
    validateVoucherEdit({ ...base, discountPercent: 21 }) ?? "",
    /maksimal 20/,
  );
  assert.match(
    validateVoucherEdit({ ...base, discountAmount: 26000 }) ?? "",
    /Rp25.000/,
  );
  assert.match(validateVoucherEdit({ ...base, validityDays: 6 }) ?? "", /7–30/);
  assert.match(
    validateVoucherEdit({ ...base, discountPercent: 11 }) ?? "",
    /Alasan wajib/,
  );
  assert.match(
    validateVoucherEdit({ ...base, validityDays: 15 }) ?? "",
    /Alasan wajib/,
  );
  assert.equal(
    validateVoucherEdit({
      ...base,
      discountPercent: 11,
      reason: "Retensi member",
    }),
    null,
  );
  assert.match(
    validateVoucherEdit({ ...base, nonCombinable: false }) ?? "",
    /digabung/,
  );
});
