-- Simplify schema: remove manual shift approval, work-log audit history, and payroll finalization/locking tables

-- 1. Drop foreign keys and indexes referencing dropped tables/columns on WorkLog
ALTER TABLE "WorkLog" DROP CONSTRAINT IF EXISTS "WorkLog_payrollItemId_fkey";
ALTER TABLE "WorkLog" DROP CONSTRAINT IF EXISTS "WorkLog_reviewedById_fkey";
DROP INDEX IF EXISTS "WorkLog_workDate_status_idx";
DROP INDEX IF EXISTS "WorkLog_payrollItemId_idx";

-- 2. Drop unused review/locking columns from WorkLog
ALTER TABLE "WorkLog"
  DROP COLUMN IF EXISTS "status",
  DROP COLUMN IF EXISTS "isLocked",
  DROP COLUMN IF EXISTS "payrollItemId",
  DROP COLUMN IF EXISTS "reviewerNote",
  DROP COLUMN IF EXISTS "reviewedById",
  DROP COLUMN IF EXISTS "reviewedAt";

CREATE INDEX IF NOT EXISTS "WorkLog_workDate_idx" ON "WorkLog"("workDate");

-- 3. Drop WorkLogHistory, PayrollItem, and PayrollPeriod tables
DROP TABLE IF EXISTS "WorkLogHistory";
DROP TABLE IF EXISTS "PayrollItem";
DROP TABLE IF EXISTS "PayrollPeriod";

-- 4. Drop unused enums
DROP TYPE IF EXISTS "WorkLogStatus";
DROP TYPE IF EXISTS "WorkLogAction";
DROP TYPE IF EXISTS "PayrollPeriodStatus";
DROP TYPE IF EXISTS "PayrollItemPaymentStatus";
