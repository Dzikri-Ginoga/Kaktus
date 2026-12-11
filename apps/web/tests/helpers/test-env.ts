import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function readEnvFile(key: string): string | undefined {
  try {
    const file = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    const line = file
      .split(/\r?\n/)
      .find((entry) => entry.startsWith(`${key}=`));
    return line
      ?.slice(key.length + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
  } catch {
    return undefined;
  }
}

const testUrl =
  process.env.DATABASE_URL_TEST ?? readEnvFile("DATABASE_URL_TEST");

if (!testUrl) {
  throw new Error(
    "DATABASE_URL_TEST is required for tests. Refusing to run against the primary database.",
  );
}

const parsed = new URL(testUrl);
const host = parsed.hostname;
const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
  throw new Error(`Test DB host is not local: ${host}`);
}
if (!database.toLowerCase().includes("test")) {
  throw new Error(`Test DB name must contain "test": ${database}`);
}

process.env.DATABASE_URL = testUrl;

export const testDatabaseName = database;

export async function truncateAll() {
  const { db } = await import("../../src/lib/db");
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length) {
    const list = tables.map((t) => `"${t.tablename}"`).join(", ");
    await db.$executeRawUnsafe(
      `TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`,
    );
  }
  console.log(`[test-db] using ${database}`);
}
