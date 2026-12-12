import { PointReason } from "@prisma/client";
import { db } from "@/lib/db";

export async function voidSaleService(input: {
  saleId: string;
  adminId: string;
  reason: string;
}) {
  const reason = input.reason.trim();
  if (reason.length < 3) {
    throw new Error("Alasan void minimal 3 karakter.");
  }

  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Sale"
      WHERE id = ${input.saleId}
      FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new Error("Transaksi kasir tidak ditemukan.");
    }

    const sale = await tx.sale.findUnique({
      where: { id: input.saleId },
      include: {
        points: {
          where: { reason: PointReason.SALE_COMPLETED, delta: { gt: 0 } },
        },
      },
    });
    if (!sale) throw new Error("Transaksi kasir tidak ditemukan.");
    if (sale.voidedAt) {
      throw new Error("Transaksi ini sudah di-void sebelumnya.");
    }

    const voidedAt = new Date();
    await tx.sale.update({
      where: { id: sale.id },
      data: {
        voidedAt,
        voidReason: reason,
        voidedById: input.adminId,
      },
    });

    // Tarik kembali poin jika transaksi ini pernah memberi poin (saldo boleh minus)
    let reversedPoints = 0;
    if (sale.memberId && sale.points.length > 0) {
      const totalEarned = sale.points.reduce((sum, p) => sum + p.delta, 0);
      if (totalEarned > 0) {
        await tx.pointLedger.create({
          data: {
            userId: sale.memberId,
            saleId: sale.id,
            delta: -totalEarned,
            reason: PointReason.ADJUSTMENT,
            note: `Penarikan poin akibat void transaksi kasir ${sale.receiptNumber}: ${reason}`,
          },
        });
        reversedPoints = totalEarned;
      }
    }

    return {
      receiptNumber: sale.receiptNumber,
      voidedAt,
      reversedPoints,
    };
  });
}
