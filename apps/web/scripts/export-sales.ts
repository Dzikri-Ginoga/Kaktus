/**
 * Ekspor riwayat pembelian (Sale + SaleItem) ke CSV untuk keperluan data science.
 *
 * Satu baris = satu item dalam satu transaksi. Kolom:
 *   member_id, receipt, timestamp, category_raw, item, qty, price
 *
 * - member_id   : kosong untuk tamu tanpa akun
 * - timestamp   : ISO 8601 UTC (contoh 2026-11-20T03:15:00.000Z). Waktu WIB = UTC+7
 * - category_raw: MenuItem.category apa adanya (12 kategori menu), TIDAK dikelompokkan / di-encode
 * - item        : SaleItem.itemName (nama saat transaksi terjadi)
 * - price       : SaleItem.unitPrice (harga satuan saat transaksi), bukan subtotal
 *
 * Data tidak dibersihkan sama sekali. Preprocessing dilakukan di sisi tim data.
 * Skrip yang sama dipakai untuk data dummy sekarang dan data asli nanti (format kolom identik).
 *
 * Pemakaian (dari apps/web):
 *   pnpm export:sales
 *   pnpm export:sales -- --out exports/sales_real.csv --from 2026-06-01 --to 2026-11-30
 *
 * --from / --to bersifat opsional, format YYYY-MM-DD, dibaca sebagai tanggal WIB (inklusif).
 */
import { PrismaClient } from "@prisma/client";
import { createWriteStream, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const prisma = new PrismaClient();

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

const csvCell = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return "";
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

async function main() {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const outPath = resolve(
    process.cwd(),
    arg("out") ?? `exports/sales_${today}.csv`,
  );
  const from = arg("from");
  const to = arg("to");

  const createdAt: { gte?: Date; lt?: Date } = {};
  if (from) createdAt.gte = new Date(`${from}T00:00:00+07:00`);
  if (to) {
    const end = new Date(`${to}T00:00:00+07:00`);
    end.setDate(end.getDate() + 1);
    createdAt.lt = end;
  }
  const where =
    from || to
      ? { sale: { createdAt, voidedAt: null } }
      : { sale: { voidedAt: null } };

  mkdirSync(dirname(outPath), { recursive: true });
  const out = createWriteStream(outPath, { encoding: "utf8" });
  out.write("member_id,receipt,timestamp,category_raw,item,qty,price\n");

  const BATCH = 5000;
  let cursor: string | undefined;
  let rows = 0;
  const receipts = new Set<string>();

  for (;;) {
    const batch = await prisma.saleItem.findMany({
      where,
      take: BATCH,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: [{ sale: { createdAt: "asc" } }, { id: "asc" }],
      select: {
        id: true,
        itemName: true,
        quantity: true,
        unitPrice: true,
        menuItem: { select: { category: true } },
        sale: {
          select: { memberId: true, receiptNumber: true, createdAt: true },
        },
      },
    });
    if (batch.length === 0) break;

    for (const it of batch) {
      receipts.add(it.sale.receiptNumber);
      out.write(
        [
          csvCell(it.sale.memberId),
          csvCell(it.sale.receiptNumber),
          csvCell(it.sale.createdAt.toISOString()),
          csvCell(it.menuItem.category),
          csvCell(it.itemName),
          csvCell(it.quantity),
          csvCell(it.unitPrice),
        ].join(",") + "\n",
      );
      rows++;
    }
    cursor = batch[batch.length - 1]?.id;
    if (batch.length < BATCH) break;
  }

  await new Promise<void>((done, fail) => {
    out.end(() => done());
    out.on("error", fail);
  });
  console.log(
    `✅ Exported ${rows} item rows from ${receipts.size} sales -> ${outPath}`,
  );
}

main()
  .catch((e) => {
    console.error("❌ Export error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
