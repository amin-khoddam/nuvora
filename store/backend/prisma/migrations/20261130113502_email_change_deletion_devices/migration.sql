-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SecurityEventType" ADD VALUE 'EMAIL_CHANGE_REQUESTED';
ALTER TYPE "SecurityEventType" ADD VALUE 'EMAIL_CHANGED';
ALTER TYPE "SecurityEventType" ADD VALUE 'ACCOUNT_DELETED';

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "browser" VARCHAR(50),
ADD COLUMN     "deviceType" VARCHAR(20),
ADD COLUMN     "ipMasked" VARCHAR(64),
ADD COLUMN     "os" VARCHAR(50);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "EmailChangeToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "newEmail" TEXT NOT NULL,
    "newEmailNormalized" TEXT NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailChangeToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailChangeToken_tokenHash_key" ON "EmailChangeToken"("tokenHash");

-- CreateIndex
CREATE INDEX "EmailChangeToken_userId_createdAt_idx" ON "EmailChangeToken"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "EmailChangeToken_expiresAt_idx" ON "EmailChangeToken"("expiresAt");

-- AddForeignKey
ALTER TABLE "EmailChangeToken" ADD CONSTRAINT "EmailChangeToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EmailChangeToken"
    ADD CONSTRAINT "EmailChangeToken_expiry_chk" CHECK ("expiresAt" > "createdAt"),
  ADD CONSTRAINT "EmailChangeToken_hash_chk" CHECK ("tokenHash" ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT "EmailChangeToken_email_chk" CHECK ("newEmailNormalized" = lower("newEmailNormalized"));

-- A user is deleted exactly when it has a deletion date.
ALTER TABLE "User"
    ADD CONSTRAINT "User_deleted_chk" CHECK (("status" = 'DELETED') = ("deletedAt" IS NOT NULL));