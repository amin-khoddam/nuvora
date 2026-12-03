/*
  Warnings:

  - You are about to drop the column `nationality` on the `User` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'PREFER_NOT_TO_SAY');

-- AlterTable
ALTER TABLE "User" DROP COLUMN "nationality",
ADD COLUMN     "gender" "Gender";
