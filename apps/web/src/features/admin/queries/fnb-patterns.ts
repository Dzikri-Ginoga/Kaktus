import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export type MenuGroupName =
  "Kopi" | "Non-kopi" | "Makanan Berat" | "Snack" | "Tambahan";

const CATEGORY_TO_GROUP: Record<string, MenuGroupName> = {
  CLASSIC: "Kopi",
  SIGNATURE: "Kopi",
  FLAVOURED_LATTE: "Kopi",
  NON_COFFEE: "Non-kopi",
  REFRESHER: "Non-kopi",
  TEA_BASED: "Non-kopi",
  MAIN_COURSE: "Makanan Berat",
  RAMEN: "Makanan Berat",
  RICE_BOWL: "Makanan Berat",
  STARTER: "Snack",
  APPETIZER: "Snack",
  EXTRAS: "Tambahan",
};

const MENU_GROUP_ORDER: MenuGroupName[] = [
  "Kopi",
  "Makanan Berat",
  "Non-kopi",
  "Snack",
  "Tambahan",
];

const PAYMENT_METHOD_ORDER = ["QRIS", "CASH", "DEBIT", "TRANSFER"] as const;

function normalizePaymentMethod(raw: string): string {
  const normalized = raw.trim().toUpperCase();
  if (
    normalized === "CASH" ||
    normalized === "QRIS" ||
    normalized === "TRANSFER" ||
    normalized === "DEBIT"
  ) {
    return normalized;
  }
  return "LAINNYA";
}

function computeMedian(sortedAsc: number[]): number {
  if (sortedAsc.length === 0) return 0;
  const mid = Math.floor(sortedAsc.length / 2);
  if (sortedAsc.length % 2 === 1) {
    return sortedAsc[mid];
  }
  return Math.round((sortedAsc[mid - 1] + sortedAsc[mid]) / 2);
}

export type FnbPatternsData = {
  rangeDays: number;
  generatedAt: string;
  rawTotalSales: number;
  cleanSales: number;
  excludedOutOfHours: number;
  excludedHighQty: number;
  activeDays: number;
  avgTransactionsPerDay: number;
  avgOrderValue: number;
  medianOrderValue: number;
  memberSales: number;
  guestSales: number;
  memberSharePct: number;
  memberAvgOrderValue: number;
  guestAvgOrderValue: number;
  peakHourLabel: string;
  peakHourCount: number;
  quietHourLabel: string;
  menuGroups: Array<{
    group: MenuGroupName;
    itemQty: number;
    revenue: number;
    qtySharePct: number;
    revenueSharePct: number;
  }>;
  topGroupBundles: Array<{
    pair: string;
    groupA: MenuGroupName;
    groupB: MenuGroupName;
    coCount: number;
    sharePct: number;
    strength: "Kuat" | "Sedang";
  }>;
  topItemBundles: Array<{
    pair: string;
    coCount: number;
    sharePct: number;
  }>;
  paymentMethods: Array<{
    method: string;
    count: number;
    percentage: number;
    revenue: number;
  }>;
  hourlyTraffic: Array<{
    hour: string;
    transactions: number;
    revenue: number;
  }>;
};

async function computeFnbPatterns(rangeDays: number): Promise<FnbPatternsData> {
  const now = new Date();
  const since =
    rangeDays > 0
      ? new Date(now.getTime() - rangeDays * 24 * 60 * 60 * 1000)
      : undefined;

  const sales = await db.sale.findMany({
    where: since
      ? { voidedAt: null, createdAt: { gte: since } }
      : { voidedAt: null },
    select: {
      id: true,
      memberId: true,
      total: true,
      paymentMethod: true,
      createdAt: true,
      items: {
        select: {
          itemName: true,
          quantity: true,
          subtotal: true,
          menuItem: { select: { category: true } },
        },
      },
    },
  });

  const rawTotalSales = sales.length;
  let excludedOutOfHours = 0;
  let excludedHighQty = 0;

  const cleanSalesList: typeof sales = [];
  for (const sale of sales) {
    const wibDate = new Date(sale.createdAt.getTime() + WIB_OFFSET_MS);
    const hour = wibDate.getUTCHours();
    const isOutOfHours = hour >= 0 && hour < 6;
    const hasHighQty = sale.items.some((item) => item.quantity >= 10);

    if (isOutOfHours) excludedOutOfHours += 1;
    if (hasHighQty) excludedHighQty += 1;
    if (!isOutOfHours && !hasHighQty) {
      cleanSalesList.push(sale);
    }
  }

  const cleanSales = cleanSalesList.length;
  const activeDateKeys = new Set<string>();
  const totals: number[] = [];

  let totalRevenue = 0;
  let memberSales = 0;
  let guestSales = 0;
  let memberRevenue = 0;
  let guestRevenue = 0;

  const groupMap = new Map<
    MenuGroupName,
    { itemQty: number; revenue: number }
  >();
  for (const g of MENU_GROUP_ORDER) {
    groupMap.set(g, { itemQty: 0, revenue: 0 });
  }

  const paymentMap = new Map<string, { count: number; revenue: number }>();
  for (const method of PAYMENT_METHOD_ORDER) {
    paymentMap.set(method, { count: 0, revenue: 0 });
  }

  const hourMap = new Map<number, { transactions: number; revenue: number }>();
  for (let h = 6; h <= 23; h++) {
    hourMap.set(h, { transactions: 0, revenue: 0 });
  }

  const groupPresenceCount = new Map<MenuGroupName, number>();
  const groupPairCount = new Map<string, number>();
  const itemPairCount = new Map<string, number>();

  for (const sale of cleanSalesList) {
    const wibDate = new Date(sale.createdAt.getTime() + WIB_OFFSET_MS);
    const dateKey = wibDate.toISOString().slice(0, 10);
    activeDateKeys.add(dateKey);

    totals.push(sale.total);
    totalRevenue += sale.total;

    if (sale.memberId) {
      memberSales += 1;
      memberRevenue += sale.total;
    } else {
      guestSales += 1;
      guestRevenue += sale.total;
    }

    const method = normalizePaymentMethod(sale.paymentMethod);
    const payEntry = paymentMap.get(method) ?? { count: 0, revenue: 0 };
    payEntry.count += 1;
    payEntry.revenue += sale.total;
    paymentMap.set(method, payEntry);

    const hour = wibDate.getUTCHours();
    const hourEntry = hourMap.get(hour) ?? { transactions: 0, revenue: 0 };
    hourEntry.transactions += 1;
    hourEntry.revenue += sale.total;
    hourMap.set(hour, hourEntry);

    const groupsInSale = new Set<MenuGroupName>();
    const itemsInSale = new Set<string>();

    for (const item of sale.items) {
      const group: MenuGroupName =
        CATEGORY_TO_GROUP[item.menuItem.category] ?? "Tambahan";
      const gEntry = groupMap.get(group) ?? { itemQty: 0, revenue: 0 };
      gEntry.itemQty += item.quantity;
      gEntry.revenue += item.subtotal;
      groupMap.set(group, gEntry);

      groupsInSale.add(group);
      const cleanName = item.itemName.trim();
      if (cleanName) itemsInSale.add(cleanName);
    }

    for (const g of groupsInSale) {
      groupPresenceCount.set(g, (groupPresenceCount.get(g) ?? 0) + 1);
    }

    const sortedGroups = Array.from(groupsInSale).sort();
    for (let i = 0; i < sortedGroups.length; i++) {
      for (let j = i + 1; j < sortedGroups.length; j++) {
        const key = `${sortedGroups[i]}|||${sortedGroups[j]}`;
        groupPairCount.set(key, (groupPairCount.get(key) ?? 0) + 1);
      }
    }

    const sortedItems = Array.from(itemsInSale).sort();
    for (let i = 0; i < sortedItems.length; i++) {
      for (let j = i + 1; j < sortedItems.length; j++) {
        const key = `${sortedItems[i]}|||${sortedItems[j]}`;
        itemPairCount.set(key, (itemPairCount.get(key) ?? 0) + 1);
      }
    }
  }

  totals.sort((a, b) => a - b);
  const activeDays = activeDateKeys.size;
  const avgTransactionsPerDay =
    activeDays > 0 ? Math.round((cleanSales / activeDays) * 10) / 10 : 0;
  const avgOrderValue =
    cleanSales > 0 ? Math.round(totalRevenue / cleanSales) : 0;
  const medianOrderValue = computeMedian(totals);
  const memberSharePct =
    cleanSales > 0 ? Math.round((memberSales / cleanSales) * 1000) / 10 : 0;
  const memberAvgOrderValue =
    memberSales > 0 ? Math.round(memberRevenue / memberSales) : 0;
  const guestAvgOrderValue =
    guestSales > 0 ? Math.round(guestRevenue / guestSales) : 0;

  const hourlyTraffic = Array.from(hourMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hour, stats]) => ({
      hour: `${String(hour).padStart(2, "0")}:00`,
      transactions: stats.transactions,
      revenue: stats.revenue,
    }));

  const nonZeroHours = hourlyTraffic.filter((h) => h.transactions > 0);
  const peakHour = nonZeroHours.reduce(
    (best, cur) => (cur.transactions > best.transactions ? cur : best),
    { hour: "-", transactions: 0, revenue: 0 },
  );
  const quietHour = nonZeroHours.reduce(
    (low, cur) => (cur.transactions < low.transactions ? cur : low),
    nonZeroHours[0] ?? { hour: "-", transactions: 0, revenue: 0 },
  );

  const totalItemQty = Array.from(groupMap.values()).reduce(
    (sum, g) => sum + g.itemQty,
    0,
  );
  const totalGroupRevenue = Array.from(groupMap.values()).reduce(
    (sum, g) => sum + g.revenue,
    0,
  );

  const menuGroups = MENU_GROUP_ORDER.map((group) => {
    const stats = groupMap.get(group) ?? { itemQty: 0, revenue: 0 };
    return {
      group,
      itemQty: stats.itemQty,
      revenue: stats.revenue,
      qtySharePct:
        totalItemQty > 0
          ? Math.round((stats.itemQty / totalItemQty) * 1000) / 10
          : 0,
      revenueSharePct:
        totalGroupRevenue > 0
          ? Math.round((stats.revenue / totalGroupRevenue) * 1000) / 10
          : 0,
    };
  });

  const topGroupBundles = Array.from(groupPairCount.entries())
    .map(([key, coCount]) => {
      const [groupA, groupB] = key.split("|||") as [
        MenuGroupName,
        MenuGroupName,
      ];
      const countA = groupPresenceCount.get(groupA) ?? 1;
      const countB = groupPresenceCount.get(groupB) ?? 1;
      const expected = (countA * countB) / Math.max(1, cleanSales);
      const lift = expected > 0 ? coCount / expected : 0;
      const sharePct =
        cleanSales > 0 ? Math.round((coCount / cleanSales) * 1000) / 10 : 0;
      return {
        pair: `${groupA} + ${groupB}`,
        groupA,
        groupB,
        coCount,
        sharePct,
        lift,
        strength: (lift >= 1.15 ? "Kuat" : "Sedang") as "Kuat" | "Sedang",
      };
    })
    .filter((entry) => entry.coCount >= 5)
    .sort((a, b) => b.coCount - a.coCount || b.lift - a.lift)
    .slice(0, 5)
    .map(({ pair, groupA, groupB, coCount, sharePct, strength }) => ({
      pair,
      groupA,
      groupB,
      coCount,
      sharePct,
      strength,
    }));

  const topItemBundles = Array.from(itemPairCount.entries())
    .map(([key, coCount]) => {
      const [itemA, itemB] = key.split("|||");
      return {
        pair: `${itemA} + ${itemB}`,
        coCount,
        sharePct:
          cleanSales > 0 ? Math.round((coCount / cleanSales) * 1000) / 10 : 0,
      };
    })
    .filter((entry) => entry.coCount >= 5)
    .sort((a, b) => b.coCount - a.coCount)
    .slice(0, 5);

  const paymentMethods = Array.from(paymentMap.entries())
    .filter(([, stats]) => stats.count > 0)
    .map(([method, stats]) => ({
      method,
      count: stats.count,
      percentage:
        cleanSales > 0 ? Math.round((stats.count / cleanSales) * 1000) / 10 : 0,
      revenue: stats.revenue,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    rangeDays,
    generatedAt: now.toISOString(),
    rawTotalSales,
    cleanSales,
    excludedOutOfHours,
    excludedHighQty,
    activeDays,
    avgTransactionsPerDay,
    avgOrderValue,
    medianOrderValue,
    memberSales,
    guestSales,
    memberSharePct,
    memberAvgOrderValue,
    guestAvgOrderValue,
    peakHourLabel: peakHour.transactions > 0 ? `${peakHour.hour} WIB` : "-",
    peakHourCount: peakHour.transactions,
    quietHourLabel: quietHour.transactions > 0 ? `${quietHour.hour} WIB` : "-",
    menuGroups,
    topGroupBundles,
    topItemBundles,
    paymentMethods,
    hourlyTraffic,
  };
}

/**
 * Aggregates cleaned F&B cashier patterns (EDA 04) with a 1-hour server cache
 * to keep dashboard navigation fast while avoiding repeated full-table scans.
 */
export async function getAdminFnbPatterns(
  rangeDays = 30,
): Promise<FnbPatternsData> {
  const safeRange = [0, 7, 30, 90].includes(rangeDays) ? rangeDays : 30;
  const cached = unstable_cache(
    () => computeFnbPatterns(safeRange),
    ["admin-fnb-patterns", String(safeRange)],
    { revalidate: 3600 },
  );
  return cached();
}
