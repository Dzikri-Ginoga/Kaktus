import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const values = await db.menuItem.findMany({
    distinct: ["name", "category"],
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: { name: true, category: true },
  });
  process.stdout.write("nama_item\tkategori\n");
  for (const item of values) {
    process.stdout.write(
      `${item.name.replace(/[\t\r\n]/g, " ")}\t${item.category.replace(/[\t\r\n]/g, " ")}\n`,
    );
  }
}

main().finally(() => db.$disconnect());
