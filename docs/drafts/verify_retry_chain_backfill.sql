-- Verification Queries: Monitoring Retry Chain Backfill
-- Run after migration apply_monitoring_retry_chain to verify data integrity
-- Replace @TOTAL_ROWS_BEFORE with actual COUNT from pre-migration snapshot

-- ============================================================
-- PRE-MIGRATION SNAPSHOT (run before migration)
-- ============================================================
-- SELECT COUNT(*) as total_rows_before FROM "MonitoringReport";
-- (Store this count in @TOTAL_ROWS_BEFORE parameter below)

-- ============================================================
-- POST-MIGRATION VERIFICATION QUERIES
-- ============================================================

-- 1. Total rows unchanged
SELECT 
  COUNT(*) as total_rows_after,
  @TOTAL_ROWS_BEFORE as expected_total,
  CASE 
    WHEN COUNT(*) = @TOTAL_ROWS_BEFORE THEN 'PASS: Row count matches'
    ELSE 'FAIL: Row count mismatch'
  END as status
FROM "MonitoringReport";

-- 2. No IN_PROGRESS reports from pre-migration data (should be 0)
SELECT 
  COUNT(*) as old_in_progress_count,
  CASE 
    WHEN COUNT(*) = 0 THEN 'PASS: No orphaned IN_PROGRESS'
    ELSE 'FAIL: Found IN_PROGRESS reports'
  END as status
FROM "MonitoringReport"
WHERE "chainStatus" = 'IN_PROGRESS' 
  AND "createdAt" < CURRENT_TIMESTAMP - INTERVAL '1 hour';

-- 3. No pending reports from pre-migration data (should be 0)
SELECT 
  COUNT(*) as old_pending_count,
  CASE 
    WHEN COUNT(*) = 0 THEN 'PASS: No orphaned pending'
    ELSE 'FAIL: Found aiProcessed=false'
  END as status
FROM "MonitoringReport"
WHERE "aiProcessed" = false 
  AND "createdAt" < CURRENT_TIMESTAMP - INTERVAL '1 hour';

-- 4. Distribution of chain statuses post-migration
SELECT 
  "chainStatus",
  COUNT(*) as count,
  ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM "MonitoringReport"), 2) as percentage
FROM "MonitoringReport"
GROUP BY "chainStatus"
ORDER BY count DESC;

-- 5. Verify CLEAN reports are FINALIZED_CLEAN
SELECT 
  COUNT(*) as clean_reports,
  SUM(CASE WHEN "chainStatus" = 'FINALIZED_CLEAN' THEN 1 ELSE 0 END) as finalized_clean_count,
  CASE 
    WHEN COUNT(*) = SUM(CASE WHEN "chainStatus" = 'FINALIZED_CLEAN' THEN 1 ELSE 0 END) 
      THEN 'PASS: All CLEAN reports finalized'
    ELSE 'FAIL: Mismatch between CLEAN AI status and FINALIZED_CLEAN chain status'
  END as status
FROM "MonitoringReport"
WHERE "aiStatus" = 'CLEAN';

-- 6. Verify non-CLEAN reports are LEGACY_CLOSED or ESCALATED
SELECT 
  COUNT(*) as messy_meragukan_null,
  SUM(CASE WHEN "chainStatus" IN ('LEGACY_CLOSED', 'ESCALATED') THEN 1 ELSE 0 END) as handled_count,
  CASE 
    WHEN COUNT(*) = SUM(CASE WHEN "chainStatus" IN ('LEGACY_CLOSED', 'ESCALATED') THEN 1 ELSE 0 END)
      THEN 'PASS: All MESSY/MERAGUKAN/NULL handled'
    ELSE 'FAIL: Unhandled messy/meragukan/null reports'
  END as status
FROM "MonitoringReport"
WHERE "aiStatus" IN ('MESSY', 'MERAGUKAN') OR "aiStatus" IS NULL;

-- 7. Verify all reports have attemptNumber=1 and parentReportId=null (old reports isolated)
SELECT 
  COUNT(*) as old_reports,
  SUM(CASE WHEN "attemptNumber" = 1 AND "parentReportId" IS NULL THEN 1 ELSE 0 END) as root_count,
  CASE 
    WHEN COUNT(*) = SUM(CASE WHEN "attemptNumber" = 1 AND "parentReportId" IS NULL THEN 1 ELSE 0 END)
      THEN 'PASS: All old reports are roots (attemptNumber=1, no parent)'
    ELSE 'FAIL: Found anomalous attempt numbers or parent references in old data'
  END as status
FROM "MonitoringReport"
WHERE "createdAt" < CURRENT_TIMESTAMP - INTERVAL '1 hour';

-- 8. Verify parentReportId/attemptNumber consistency (unique within chain)
SELECT 
  "parentReportId",
  "attemptNumber",
  COUNT(*) as duplicate_count
FROM "MonitoringReport"
WHERE "parentReportId" IS NOT NULL
GROUP BY "parentReportId", "attemptNumber"
HAVING COUNT(*) > 1;
-- (Expected: 0 rows, constraint should prevent duplicates)

-- 9. Verify all aiProcessed=true for pre-migration reports
SELECT 
  COUNT(*) as old_reports,
  SUM(CASE WHEN "aiProcessed" = true THEN 1 ELSE 0 END) as processed_count,
  CASE 
    WHEN COUNT(*) = SUM(CASE WHEN "aiProcessed" = true THEN 1 ELSE 0 END)
      THEN 'PASS: All old reports marked aiProcessed=true'
    ELSE 'FAIL: Found old reports with aiProcessed=false'
  END as status
FROM "MonitoringReport"
WHERE "createdAt" < CURRENT_TIMESTAMP - INTERVAL '1 hour';

-- 10. Verify extraAttempts=0 for all old reports
SELECT 
  COUNT(*) as old_reports,
  SUM(CASE WHEN "extraAttempts" = 0 THEN 1 ELSE 0 END) as zero_extra_count,
  CASE 
    WHEN COUNT(*) = SUM(CASE WHEN "extraAttempts" = 0 THEN 1 ELSE 0 END)
      THEN 'PASS: All old reports have extraAttempts=0'
    ELSE 'FAIL: Found old reports with extraAttempts > 0'
  END as status
FROM "MonitoringReport"
WHERE "createdAt" < CURRENT_TIMESTAMP - INTERVAL '1 hour';

-- ============================================================
-- SUMMARY
-- ============================================================
SELECT 
  'Backfill Verification' as check_type,
  CASE 
    WHEN (SELECT COUNT(*) FROM "MonitoringReport") = @TOTAL_ROWS_BEFORE THEN 'PASS'
    ELSE 'FAIL'
  END as overall_status,
  NOW() as verified_at;
