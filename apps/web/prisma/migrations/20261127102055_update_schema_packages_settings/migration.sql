/*
  Warnings:

  - A unique constraint covering the columns `[name]` on the table `Package` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "PackageType" AS ENUM ('VENUE_ONLY', 'FNB_INCLUSIVE', 'MEETING_PLUS');

-- AlterTable
ALTER TABLE "Package" ADD COLUMN     "serviceChargePercent" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "type" "PackageType" NOT NULL DEFAULT 'VENUE_ONLY';

-- CreateTable
CREATE TABLE "_PackageToRoom" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_PackageToRoom_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_PackageToRoom_B_index" ON "_PackageToRoom"("B");

-- CreateIndex
CREATE UNIQUE INDEX "Package_name_key" ON "Package"("name");

-- AddForeignKey
ALTER TABLE "_PackageToRoom" ADD CONSTRAINT "_PackageToRoom_A_fkey" FOREIGN KEY ("A") REFERENCES "Package"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PackageToRoom" ADD CONSTRAINT "_PackageToRoom_B_fkey" FOREIGN KEY ("B") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;
