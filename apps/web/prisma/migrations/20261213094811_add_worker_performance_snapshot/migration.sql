-- CreateTable
CREATE TABLE "WorkerPerformanceSnapshot" (
    "key" TEXT NOT NULL,
    "windowDays" INTEGER NOT NULL DEFAULT 30,
    "dataJson" JSONB,
    "computedAt" TIMESTAMPTZ(3),
    "lastAttemptAt" TIMESTAMPTZ(3),
    "lastStatus" TEXT NOT NULL DEFAULT 'OK',
    "lastError" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkerPerformanceSnapshot_pkey" PRIMARY KEY ("key")
);
