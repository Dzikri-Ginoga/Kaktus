import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient() {
  return new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? process.env.PRISMA_LOG_QUERIES === "1"
          ? ["query", "error", "warn"]
          : ["error", "warn"]
        : ["error"],
  });
}

const cachedPrisma = globalForPrisma.prisma;
const isCachedStale =
  process.env.NODE_ENV !== "production" &&
  cachedPrisma !== undefined &&
  !("fnbPackage" in cachedPrisma);

export const db =
  cachedPrisma && !isCachedStale ? cachedPrisma : createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
