export const transactionVoucherConfig = {
  categories: {
    n_kopi: ["kopi", "coffee", "espresso", "americano", "latte", "cappuccino"],
    n_non_kopi: [
      "non-coffee",
      "non coffee",
      "matcha",
      "tea",
      "teh",
      "chocolate",
      "cokelat",
      "mojito",
      "juice",
      "jus",
      "soda",
      "milkshake",
    ],
    n_makanan_berat: [
      "rice",
      "nasi",
      "ramen",
      "curry",
      "pasta",
      "main course",
      "makanan berat",
      "ayam",
      "burger",
      "steak",
    ],
    n_snack: [
      "snack",
      "gyoza",
      "platter",
      "fries",
      "kentang",
      "dessert",
      "cake",
      "pastry",
      "roti",
      "donut",
    ],
  },
  databaseCategories: {
    APPETIZER: "n_snack",
    CLASSIC: "n_kopi",
    EXTRAS: "lain",
    FLAVOURED_LATTE: "n_kopi",
    MAIN_COURSE: "n_makanan_berat",
    NON_COFFEE: "n_non_kopi",
    RAMEN: "n_makanan_berat",
    REFRESHER: "n_non_kopi",
    RICE_BOWL: "n_makanan_berat",
    SIGNATURE: "n_kopi",
    STARTER: "n_snack",
    TEA_BASED: "n_non_kopi",
  },
  categoryProposals: [
    { itemName: "APPETIZER", field: "n_snack" },
    { itemName: "CLASSIC", field: "n_kopi" },
    { itemName: "EXTRAS", field: "lain" },
    { itemName: "FLAVOURED_LATTE", field: "n_kopi" },
    { itemName: "MAIN_COURSE / RAMEN / RICE_BOWL", field: "n_makanan_berat" },
    { itemName: "NON_COFFEE / REFRESHER / TEA_BASED", field: "n_non_kopi" },
    { itemName: "SIGNATURE", field: "n_kopi" },
    { itemName: "STARTER", field: "n_snack" },
    { itemName: "Kategori POS tidak dikenal", field: "lain" },
  ],
  batch: {
    maxSales: 100,
    minimumMemberSales: 2,
    voucherCooldownDays: 30,
    controlPercent: 20,
  },
  memberSegments: { rareOrNewMaxSales: 2, loyalMinSales: 10 },
  editLimits: {
    maxDiscountPercent: 20,
    maxDiscountAmount: 25000,
    minValidityDays: 7,
    maxValidityDays: 30,
    nonCombinable: true,
  },
  modelName: "transaction-voucher-classifier",
  offers: {
    drink: {
      type: "discount",
      percent: 10,
      maxAmount: 10000,
      validityDays: 14,
      nonCombinable: true,
    },
    meal: {
      type: "discount",
      percent: 10,
      maxAmount: 15000,
      validityDays: 14,
      nonCombinable: true,
    },
    room: {
      type: "room",
      percent: 10,
      freeExtraHour: true,
      minimumBookingHours: 2,
      validityDays: 30,
      nonCombinable: true,
    },
    rareOrNew: {
      type: "discount",
      percent: 15,
      maxAmount: 15000,
      minValidityDays: 7,
      maxValidityDays: 14,
      nonCombinable: true,
    },
    loyal: {
      type: "non-discount",
      benefits: ["minuman gratis", "upgrade minuman"],
      validityDays: 30,
      nonCombinable: true,
    },
  },
  modelLabels: {
    0: {
      raw: "Snack & Chill (Nongkrong)",
      name: "Santai & Camilan",
      offerCategory: "drink",
    },
    1: {
      raw: "Non-Coffee Drinker",
      name: "Penyuka Non-Kopi",
      offerCategory: "drink",
    },
    2: {
      raw: "Heavy Meal (Makan Berat)",
      name: "Penyuka Makanan Berat",
      offerCategory: "meal",
    },
    3: {
      raw: "Coffee Solo / Purist",
      name: "Penikmat Kopi",
      offerCategory: "drink",
    },
    4: {
      raw: "Group / Meeting Order",
      name: "Rombongan / Meeting",
      offerCategory: "room",
    },
  },
  segments: [
    {
      clusterId: 0,
      name: "Snack & Chill (Nongkrong)",
      meaning:
        "Transaksi didominasi snack dan kombinasi lebih dari dua kelompok menu.",
      offerCategory: "drink",
    },
    {
      clusterId: 1,
      name: "Non-Coffee Drinker",
      meaning:
        "Transaksi fokus pada minuman non-kopi tanpa makanan pendamping.",
      offerCategory: "drink",
    },
    {
      clusterId: 2,
      name: "Heavy Meal (Makan Berat)",
      meaning:
        "Transaksi bernilai belanja dan harga rata-rata item tinggi dari makanan berat.",
      offerCategory: "meal",
    },
    {
      clusterId: 3,
      name: "Coffee Solo / Purist",
      meaning: "Transaksi murni pembelian kopi dengan nominal hemat.",
      offerCategory: "drink",
    },
    {
      clusterId: 4,
      name: "Group / Meeting Order",
      meaning: "Transaksi berskala besar seperti pesanan rombongan/meeting.",
      offerCategory: "room",
    },
  ],
} as const;

export type VoucherCategory = keyof typeof transactionVoucherConfig.categories;

export function getSegmentSource(segmentName: string) {
  return segmentName === "Jarang / baru" ||
    segmentName === "Loyal" ||
    segmentName === "Kelompok pembanding"
    ? "Aturan"
    : "Model";
}

export function resolveVoucherPolicy(input: {
  saleCount: number;
  clusterId: number;
  segmentName: string;
}) {
  const modelLabel =
    transactionVoucherConfig.modelLabels[
      input.clusterId as keyof typeof transactionVoucherConfig.modelLabels
    ];
  if (!modelLabel || input.segmentName.trim() !== modelLabel.raw) return null;
  if (
    input.saleCount <= transactionVoucherConfig.memberSegments.rareOrNewMaxSales
  ) {
    return {
      name: "Jarang / baru",
      rawModelLabel: modelLabel.raw,
      offer: transactionVoucherConfig.offers.rareOrNew,
    };
  }
  if (
    input.saleCount >= transactionVoucherConfig.memberSegments.loyalMinSales
  ) {
    return {
      name: "Loyal",
      rawModelLabel: modelLabel.raw,
      offer: transactionVoucherConfig.offers.loyal,
    };
  }
  return {
    name: modelLabel.name,
    rawModelLabel: modelLabel.raw,
    offer: transactionVoucherConfig.offers[modelLabel.offerCategory],
  };
}

export function validateDiscountOffer(input: {
  benefitType: string;
  discountPercent: number;
  discountAmount: number;
}) {
  if (
    input.discountPercent >
    transactionVoucherConfig.editLimits.maxDiscountPercent
  )
    return "Diskon maksimal 20%.";
  if (
    input.discountAmount > transactionVoucherConfig.editLimits.maxDiscountAmount
  )
    return "Nominal diskon maksimal Rp25.000.";
  if (input.benefitType === "discount" && input.discountPercent <= 0)
    return "Diskon wajib lebih dari 0%.";
  if (input.benefitType === "discount" && input.discountAmount <= 0)
    return "Maksimal nominal diskon wajib lebih dari Rp0.";
  return null;
}
export type VoucherCounts = Record<VoucherCategory, number> & { lain: number };

export function mapItemCategory(name: string): VoucherCategory | "lain" {
  const normalized = name.trim().toLocaleLowerCase("id-ID");
  for (const [field, names] of Object.entries(
    transactionVoucherConfig.categories,
  ) as [VoucherCategory, readonly string[]][]) {
    if (names.some((item) => normalized.includes(item))) return field;
  }
  return "lain";
}

export function mapDatabaseCategory(
  category: string,
): VoucherCategory | "lain" {
  return (
    transactionVoucherConfig.databaseCategories[
      category as keyof typeof transactionVoucherConfig.databaseCategories
    ] ?? "lain"
  );
}

export function mapSaleItemCategory(item: {
  itemName: string;
  category?: string;
}): VoucherCategory | "lain" {
  if (
    item.category &&
    Object.hasOwn(transactionVoucherConfig.databaseCategories, item.category)
  )
    return mapDatabaseCategory(item.category);
  return mapItemCategory(item.itemName);
}

export function summarizeUnclassifiedItems(
  items: { itemName: string; quantity: number; category?: string }[],
) {
  const { counts, totalQuantity } = countSaleItems(items);
  return {
    unclassifiedQuantity: counts.lain,
    totalQuantity,
    unclassifiedPercent: totalQuantity
      ? (counts.lain / totalQuantity) * 100
      : 0,
  };
}

export function summarizeUnclassifiedSales(
  sales: {
    items: { itemName: string; quantity: number; category?: string }[];
  }[],
) {
  const perSale = sales.map((sale) => summarizeUnclassifiedItems(sale.items));
  const unclassifiedTransactions = perSale.filter(
    (summary) => summary.unclassifiedQuantity > 0,
  ).length;
  const itemTotals = perSale.reduce(
    (totals, summary) => ({
      unknown: totals.unknown + summary.unclassifiedQuantity,
      all: totals.all + summary.totalQuantity,
    }),
    { unknown: 0, all: 0 },
  );
  return {
    unclassifiedTransactions,
    transactionPercent: perSale.length
      ? (unclassifiedTransactions / perSale.length) * 100
      : 0,
    unclassifiedQuantity: itemTotals.unknown,
    totalQuantity: itemTotals.all,
    itemPercent: itemTotals.all
      ? (itemTotals.unknown / itemTotals.all) * 100
      : 0,
  };
}

export function countSaleItems(
  items: { itemName: string; quantity: number; category?: string }[],
) {
  const counts: VoucherCounts = {
    n_kopi: 0,
    n_non_kopi: 0,
    n_makanan_berat: 0,
    n_snack: 0,
    lain: 0,
  };
  let totalQuantity = 0;
  for (const item of items) {
    const field = mapSaleItemCategory(item);
    counts[field] += item.quantity;
    totalQuantity += item.quantity;
  }
  return {
    counts,
    totalQuantity,
    unclassifiedPercent: totalQuantity
      ? (counts.lain / totalQuantity) * 100
      : 0,
  };
}

export function selectVoucherBatch<T extends { memberId: string }>(
  eligible: T[],
) {
  const selected = eligible.slice(0, transactionVoucherConfig.batch.maxSales);
  return {
    selected,
    controlMembers: assignControlGroup(selected.map((entry) => entry.memberId)),
  };
}

export function assignControlGroup(
  memberIds: string[],
  percent = transactionVoucherConfig.batch.controlPercent,
) {
  const count = Math.floor((memberIds.length * percent) / 100);
  const hash = (value: string) => {
    let result = 2166136261;
    for (const character of value)
      result = Math.imul(result ^ character.charCodeAt(0), 16777619);
    return result >>> 0;
  };
  return new Set(
    [...memberIds]
      .sort((left, right) => hash(left) - hash(right))
      .slice(0, count),
  );
}

export function isEligibleForVoucherBatch(input: {
  saleCount: number;
  hasActiveRecommendation: boolean;
  lastVoucherAt: Date | null;
  now: Date;
}) {
  const cooldown =
    transactionVoucherConfig.batch.voucherCooldownDays * 24 * 60 * 60 * 1000;
  return (
    input.saleCount >= transactionVoucherConfig.batch.minimumMemberSales &&
    !input.hasActiveRecommendation &&
    (!input.lastVoucherAt ||
      input.now.getTime() - input.lastVoucherAt.getTime() >= cooldown)
  );
}

export function validateVoucherEdit(input: {
  discountPercent: number;
  discountAmount: number;
  validityDays: number;
  recommendedDiscountPercent: number;
  recommendedDiscountAmount: number;
  recommendedValidityDays: number;
  reason: string;
  nonCombinable: boolean;
}) {
  if (!input.nonCombinable)
    return "Voucher tidak boleh digabung dengan promo lain.";
  const limits = transactionVoucherConfig.editLimits;
  if (
    !Number.isFinite(input.discountPercent) ||
    input.discountPercent < 0 ||
    input.discountPercent > limits.maxDiscountPercent
  )
    return "Diskon maksimal 20%.";
  if (
    !Number.isFinite(input.discountAmount) ||
    input.discountAmount < 0 ||
    input.discountAmount > limits.maxDiscountAmount
  )
    return "Nominal diskon maksimal Rp25.000.";
  if (
    !Number.isInteger(input.validityDays) ||
    input.validityDays < limits.minValidityDays ||
    input.validityDays > limits.maxValidityDays
  )
    return "Masa berlaku harus 7–30 hari.";
  if (
    input.discountPercent > input.recommendedDiscountPercent ||
    input.discountAmount > input.recommendedDiscountAmount ||
    input.validityDays > input.recommendedValidityDays
  ) {
    if (input.reason.trim().length < 5)
      return "Alasan wajib diisi saat manfaat dinaikkan dari rekomendasi.";
  }
  return null;
}

export async function issueVoucher(): Promise<void> {
  throw new Error("Penerbitan voucher belum diaktifkan.");
}
