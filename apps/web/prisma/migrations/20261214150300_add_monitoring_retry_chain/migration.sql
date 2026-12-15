-- Migration: add_monitoring_retry_chain
-- Description: Add retry chain tracking, aiProcessed flag, admin override reason, extraAttempts, LEGACY_CLOSED status, audit events
-- Status: DRAFT
-- Risk: Index recreation (DROP + CREATE) may briefly lock MonitoringReport table during migration.
--       Run during maintenance window. Partial unique index uses COALESCE(parentReportId, id) for root normalization;
--       if Prisma client regenerates schema differently, verify index stability with `prisma migrate diff`.

-- Create ChainStatus enum with all supported statuses
CREATE TYPE "ChainStatus" AS ENUM (
  'IN_PROGRESS',
  'FINALIZED_CLEAN',
  'ESCALATED',
  'LEGACY_CLOSED'
);

-- Create MonitoringChainEventType enum
CREATE TYPE "MonitoringChainEventType" AS ENUM ('FORCE_FINALIZED', 'REOPENED', 'ESCALATED');

-- Add retry chain columns to MonitoringReport
ALTER TABLE "MonitoringReport" 
  ADD COLUMN "attemptNumber" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "parentReportId" TEXT,
  ADD COLUMN "chainStatus" "ChainStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  ADD COLUMN "finalizedAt" TIMESTAMPTZ(3),
  ADD COLUMN "retryReason" TEXT,
  ADD COLUMN "escalationReason" TEXT,
  ADD COLUMN "adminOverrideBy" TEXT,
  ADD COLUMN "adminOverrideAt" TIMESTAMPTZ(3),
  ADD COLUMN "adminOverrideReason" TEXT,
  ADD COLUMN "aiProcessed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "aiFailureCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extraAttempts" INTEGER NOT NULL DEFAULT 0;

-- Add foreign keys
ALTER TABLE "MonitoringReport"
  ADD CONSTRAINT "MonitoringReport_adminOverrideBy_fkey" 
  FOREIGN KEY ("adminOverrideBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "MonitoringReport"
  ADD CONSTRAINT "MonitoringReport_parentReportId_fkey"
  FOREIGN KEY ("parentReportId") REFERENCES "MonitoringReport"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Add unique constraint for attempts within chain
ALTER TABLE "MonitoringReport"
  ADD CONSTRAINT "MonitoringReport_parentReportId_attemptNumber_key"
  UNIQUE ("parentReportId", "attemptNumber");

-- Add indexes
CREATE INDEX "MonitoringReport_parentReportId_idx" ON "MonitoringReport"("parentReportId");
CREATE INDEX "MonitoringReport_chainStatus_idx" ON "MonitoringReport"("chainStatus");

-- Add partial unique index: one pending per chain (using root ID normalization)
CREATE UNIQUE INDEX "MonitoringReport_one_pending_per_chain_idx"
  ON "MonitoringReport"((COALESCE("parentReportId", "id")))
  WHERE "aiProcessed" = false;

-- Create MonitoringChainEvent audit table
CREATE TABLE "MonitoringChainEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "rootReportId" TEXT NOT NULL,
  "type" "MonitoringChainEventType" NOT NULL,
  "actorId" TEXT NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT "MonitoringChainEvent_rootReportId_fkey" 
    FOREIGN KEY ("rootReportId") REFERENCES "MonitoringReport"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "MonitoringChainEvent_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "MonitoringChainEvent_rootReportId_createdAt_idx" ON "MonitoringChainEvent"("rootReportId", "createdAt");
CREATE INDEX "MonitoringChainEvent_createdAt_idx" ON "MonitoringChainEvent"("createdAt");

-- =============================================
-- BACKFILL: Migrate existing reports
-- =============================================

-- Step 1: CLEAN reports → FINALIZED_CLEAN
UPDATE "MonitoringReport"
SET 
  "chainStatus" = 'FINALIZED_CLEAN'::"ChainStatus",
  "aiProcessed" = true,
  "finalizedAt" = "createdAt"
WHERE "aiStatus" = 'CLEAN' AND "chainStatus" = 'IN_PROGRESS';

-- Step 2: MESSY/MERAGUKAN reports → LEGACY_CLOSED
UPDATE "MonitoringReport"
SET 
  "chainStatus" = 'LEGACY_CLOSED'::"ChainStatus",
  "aiProcessed" = true
WHERE "aiStatus" IN ('MESSY', 'MERAGUKAN') AND "chainStatus" = 'IN_PROGRESS';

-- Step 3: Reports without AI result → LEGACY_CLOSED
UPDATE "MonitoringReport"
SET 
  "chainStatus" = 'LEGACY_CLOSED'::"ChainStatus",
  "aiProcessed" = true
WHERE "aiStatus" IS NULL AND "chainStatus" = 'IN_PROGRESS';

-- =============================================
-- VERIFICATION QUERIES (run after backfill)
-- =============================================

-- Verify row counts unchanged
-- Before migration: SELECT COUNT(*) FROM "MonitoringReport";
-- After migration: SELECT COUNT(*) FROM "MonitoringReport";
-- (Counts should match)

-- Verify no IN_PROGRESS reports from old data
SELECT COUNT(*) as old_in_progress_count
FROM "MonitoringReport"
WHERE "chainStatus" = 'IN_PROGRESS' AND "createdAt" < NOW() - INTERVAL '1 hour';
-- Expected: 0

-- Verify no pending reports from old data
SELECT COUNT(*) as old_pending_count
FROM "MonitoringReport"
WHERE "aiProcessed" = false AND "createdAt" < NOW() - INTERVAL '1 hour';
-- Expected: 0

-- Verify distribution of chain statuses
SELECT "chainStatus", COUNT(*) as count
FROM "MonitoringReport"
GROUP BY "chainStatus"
ORDER BY count DESC;

-- =============================================
-- ROLLBACK (if needed)
-- WARNING: All data in new columns will be lost
-- =============================================

-- DROP TABLE "MonitoringChainEvent";
-- DROP TYPE "MonitoringChainEventType";
-- DROP INDEX IF EXISTS "MonitoringReport_one_pending_per_chain_idx";
-- DROP INDEX IF EXISTS "MonitoringReport_chainStatus_idx";
-- DROP INDEX IF EXISTS "MonitoringReport_parentReportId_idx";
-- ALTER TABLE "MonitoringReport" DROP CONSTRAINT IF EXISTS "MonitoringReport_parentReportId_attemptNumber_key";
-- ALTER TABLE "MonitoringReport" DROP CONSTRAINT IF EXISTS "MonitoringReport_parentReportId_fkey";
-- ALTER TABLE "MonitoringReport" DROP CONSTRAINT IF EXISTS "MonitoringReport_adminOverrideBy_fkey";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "extraAttempts";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "aiFailureCount";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "aiProcessed";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "adminOverrideReason";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "adminOverrideAt";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "adminOverrideBy";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "escalationReason";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "retryReason";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "finalizedAt";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "chainStatus";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "parentReportId";
-- ALTER TABLE "MonitoringReport" DROP COLUMN IF EXISTS "attemptNumber";
-- -- Note: Cannot remove LEGACY_CLOSED from enum without recreating the type

