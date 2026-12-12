import { db } from "@/lib/db";
import { RedemptionStatus } from "@prisma/client";

export async function getMemberLoyaltyProfile(userId: string) {
  const [user, pointAgg, ledger, tiers, activeRedemptions] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        role: true,
        createdAt: true,
      },
    }),
    db.pointLedger.aggregate({
      where: { userId },
      _sum: { delta: true },
    }),
    db.pointLedger.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    db.voucherTier.findMany({
      where: { isActive: true },
      orderBy: { pointCost: "asc" },
    }),
    db.voucherRedemption.findMany({
      where: {
        userId,
        status: RedemptionStatus.ACTIVE,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      include: { tier: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  if (!user) return null;

  return {
    user,
    pointsBalance: pointAgg._sum.delta ?? 0,
    ledger,
    tiers,
    activeRedemptions,
  };
}
