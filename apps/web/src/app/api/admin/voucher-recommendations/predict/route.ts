import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { createVoucherPredictionHandler } from "@/features/admin/services/voucher-prediction";

export const maxDuration = 60;

export const POST = createVoucherPredictionHandler({
  getSession: async () => auth(),
  store: {
    findSales: async () =>
      db.sale.findMany({
        where: { memberId: { not: null }, voidedAt: null },
        include: {
          items: { include: { menuItem: { select: { category: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
    countSales: async (memberId) =>
      db.sale.count({ where: { memberId, voidedAt: null } }),
    hasActiveRecommendation: async (memberId) =>
      Boolean(
        await db.voucherRecommendation.findFirst({
          where: {
            userId: memberId,
            status: { in: ["PENDING", "APPROVED", "CONTROL"] },
          },
          select: { id: true },
        }),
      ),
    getLastVoucher: async (memberId) =>
      db.voucherRedemption.findFirst({
        where: { userId: memberId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
    createRecommendation: async (record) => {
      await db.voucherRecommendation.create({ data: record });
    },
  },
  requestPrediction: fetch,
  serviceUrl: process.env.AI_SERVICE_URL,
  apiKey: process.env.AI_INTERNAL_API_KEY,
});
