-- CreateEnum
CREATE TYPE "CleanlinessStatus" AS ENUM ('CLEAN', 'MERAGUKAN', 'MESSY');

-- AlterTable
ALTER TABLE "MonitoringReport" ADD COLUMN     "aiModelName" TEXT,
ADD COLUMN     "aiProbMessy" DOUBLE PRECISION,
ADD COLUMN     "aiStatus" "CleanlinessStatus",
ALTER COLUMN "createdAt" SET DATA TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';

-- CreateTable
CREATE TABLE "ValidationConfig" (
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'amber',
    "order" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ValidationConfig_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "MonitoringStatusOption" (
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonitoringStatusOption_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "MonitoringStatusOption_category_idx" ON "MonitoringStatusOption"("category");

-- CreateIndex
CREATE INDEX "MonitoringReport_workerId_createdAt_idx" ON "MonitoringReport"("workerId", "createdAt");

-- CreateIndex
CREATE INDEX "MonitoringReport_roomId_createdAt_idx" ON "MonitoringReport"("roomId", "createdAt");

-- CreateIndex
CREATE INDEX "MonitoringReport_shiftId_createdAt_idx" ON "MonitoringReport"("shiftId", "createdAt");

-- CreateIndex
CREATE INDEX "Sale_createdById_createdAt_idx" ON "Sale"("createdById", "createdAt");

-- CreateIndex
CREATE INDEX "WorkerShift_workerId_endsAt_idx" ON "WorkerShift"("workerId", "endsAt");

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
