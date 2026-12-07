-- AlterTable
ALTER TABLE "User" ADD COLUMN "deactivationReason" TEXT,
ADD COLUMN "deactivatedAt" TIMESTAMPTZ(6);
