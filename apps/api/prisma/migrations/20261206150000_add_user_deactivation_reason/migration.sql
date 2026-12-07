-- AlterTable
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "deactivationReason" TEXT,
ADD COLUMN IF NOT EXISTS "deactivatedAt" TIMESTAMPTZ(6);
