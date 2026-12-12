"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { PointReason, RedemptionStatus } from "@prisma/client";

export type RedeemVoucherResult =
  { success: true; voucherCode: string } | { success: false; error: string };

const SAFE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function generateVoucherCode(): string {
  const bytes = randomBytes(5);
  let suffix = "";
  for (let i = 0; i < 5; i++) {
    suffix += SAFE_ALPHABET[bytes[i] % SAFE_ALPHABET.length];
  }
  return `VCR-${suffix}`;
}

export async function redeemVoucherAction(
  tierId: string,
): Promise<RedeemVoucherResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Silakan login terlebih dahulu." };
  }

  const userId = session.user.id;

  try {
    const voucherCode = await db.$transaction(async (tx) => {
      // Kunci baris User agar dua permintaan tukar poin bersamaan tidak bisa double-spend.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

      const tier = await tx.voucherTier.findUnique({
        where: { id: tierId },
      });

      if (!tier || !tier.isActive) {
        throw new Error("Voucher tidak ditemukan atau sudah tidak aktif.");
      }

      const agg = await tx.pointLedger.aggregate({
        where: { userId },
        _sum: { delta: true },
      });
      const currentPoints = agg._sum.delta ?? 0;

      if (currentPoints < tier.pointCost) {
        throw new Error(
          `Poin Anda (${currentPoints}) belum mencukupi. Dibutuhkan ${tier.pointCost} poin.`,
        );
      }

      const code = generateVoucherCode();
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30);

      const redemption = await tx.voucherRedemption.create({
        data: {
          userId,
          tierId: tier.id,
          code,
          status: RedemptionStatus.ACTIVE,
          expiresAt,
        },
      });

      await tx.pointLedger.create({
        data: {
          userId,
          delta: -tier.pointCost,
          reason: PointReason.VOUCHER_REDEEMED,
          redemptionId: redemption.id,
          note: `Tukar ${tier.name}`,
        },
      });

      return code;
    });

    revalidatePath("/profil");
    return { success: true, voucherCode };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menukar voucher.";
    return { success: false, error: message };
  }
}
