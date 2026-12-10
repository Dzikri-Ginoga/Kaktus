import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const rows = await db.$queryRaw<
    { bucket: string; members: number; percent: number }[]
  >`
    WITH member_sales AS (
      SELECT "memberId", COUNT(*)::int AS sales
      FROM "Sale"
      WHERE "memberId" IS NOT NULL
      GROUP BY "memberId"
    ), buckets AS (
      SELECT
        CASE
          WHEN sales = 1 THEN '1'
          WHEN sales = 2 THEN '2'
          WHEN sales BETWEEN 3 AND 9 THEN '3-9'
          ELSE '10+'
        END AS bucket,
        COUNT(*)::int AS members
      FROM member_sales
      GROUP BY 1
    )
    SELECT bucket, members, ROUND(100.0 * members / SUM(members) OVER (), 2)::float AS percent
    FROM buckets
    ORDER BY CASE bucket WHEN '1' THEN 1 WHEN '2' THEN 2 WHEN '3-9' THEN 3 ELSE 4 END
  `;
  console.log(JSON.stringify(rows));
}

main().finally(() => db.$disconnect());
