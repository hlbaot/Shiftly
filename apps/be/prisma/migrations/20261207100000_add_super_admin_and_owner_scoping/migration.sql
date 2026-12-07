-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';

-- AlterTable: User.ownerId (links each employee to their branch's Business Owner)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "ownerId" UUID;

-- Backfill existing employees to the first existing BUSINESS_OWNER (Branch 1)
UPDATE "User"
SET "ownerId" = (
  SELECT "id" FROM "User" WHERE "role" = 'BUSINESS_OWNER' ORDER BY "createdAt" ASC LIMIT 1
)
WHERE "role" = 'EMPLOYEE' AND "ownerId" IS NULL;

-- AlterTable: RestaurantSetting (1-to-1 branch config per Business Owner)
CREATE SEQUENCE IF NOT EXISTS "RestaurantSetting_id_seq";
ALTER TABLE "RestaurantSetting" ALTER COLUMN "id" SET DEFAULT nextval('"RestaurantSetting_id_seq"');
SELECT setval('"RestaurantSetting_id_seq"', COALESCE((SELECT MAX("id") FROM "RestaurantSetting"), 0) + 1, false);
ALTER TABLE "RestaurantSetting" ADD COLUMN IF NOT EXISTS "ownerId" UUID;

UPDATE "RestaurantSetting"
SET "ownerId" = (
  SELECT "id" FROM "User" WHERE "role" = 'BUSINESS_OWNER' ORDER BY "createdAt" ASC LIMIT 1
)
WHERE "ownerId" IS NULL;

-- AlterTable: PayrollPeriod (scoped per ownerId / branch)
ALTER TABLE "PayrollPeriod" ADD COLUMN IF NOT EXISTS "ownerId" UUID;

UPDATE "PayrollPeriod"
SET "ownerId" = (
  SELECT "id" FROM "User" WHERE "role" = 'BUSINESS_OWNER' ORDER BY "createdAt" ASC LIMIT 1
)
WHERE "ownerId" IS NULL;

ALTER TABLE "PayrollPeriod" ALTER COLUMN "ownerId" SET NOT NULL;

-- Indexes & Unique Constraints
CREATE UNIQUE INDEX IF NOT EXISTS "RestaurantSetting_ownerId_key" ON "RestaurantSetting"("ownerId");
CREATE INDEX IF NOT EXISTS "User_ownerId_role_isActive_idx" ON "User"("ownerId", "role", "isActive");
DROP INDEX IF EXISTS "PayrollPeriod_year_month_key";
CREATE UNIQUE INDEX IF NOT EXISTS "PayrollPeriod_ownerId_year_month_key" ON "PayrollPeriod"("ownerId", "year", "month");
CREATE INDEX IF NOT EXISTS "PayrollPeriod_ownerId_idx" ON "PayrollPeriod"("ownerId");

-- Foreign Keys
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'User_ownerId_fkey') THEN
    ALTER TABLE "User" ADD CONSTRAINT "User_ownerId_fkey"
      FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RestaurantSetting_ownerId_fkey') THEN
    ALTER TABLE "RestaurantSetting" ADD CONSTRAINT "RestaurantSetting_ownerId_fkey"
      FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PayrollPeriod_ownerId_fkey') THEN
    ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_ownerId_fkey"
      FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
