/*
  Warnings:

  - A unique constraint covering the columns `[qrToken]` on the table `Room` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `qrToken` to the `Room` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ValidationStatus" AS ENUM ('VALID', 'TANPA_JADWAL', 'BUKAN_PETUGAS', 'DI_LUAR_JAM', 'MERAGUKAN');

-- AlterEnum
ALTER TYPE "BookingEventType" ADD VALUE 'DATA_MODIFIED';

-- AlterEnum
ALTER TYPE "PointReason" ADD VALUE 'MIGRATION_INITIAL_POINTS';

-- AlterTable
ALTER TABLE "Addon" ADD COLUMN     "description" TEXT;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "confirmedById" TEXT,
ADD COLUMN     "date" DATE,
ADD COLUMN     "packageId" TEXT,
ADD COLUMN     "waTemplate" TEXT;

-- AlterTable
ALTER TABLE "MonitoringReport" ADD COLUMN     "acStatus" TEXT NOT NULL DEFAULT 'dingin',
ADD COLUMN     "adminNotes" TEXT,
ADD COLUMN     "cleanlinessStatus" TEXT NOT NULL DEFAULT 'bersih',
ADD COLUMN     "furnitureStatus" TEXT NOT NULL DEFAULT 'rapi',
ADD COLUMN     "outletsStatus" TEXT NOT NULL DEFAULT 'normal',
ADD COLUMN     "plantsStatus" TEXT NOT NULL DEFAULT 'segar',
ADD COLUMN     "validationReason" TEXT,
ADD COLUMN     "validationScore" DOUBLE PRECISION,
ADD COLUMN     "validationStatus" "ValidationStatus" NOT NULL DEFAULT 'VALID',
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedById" TEXT;

-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "areaFloor" TEXT NOT NULL DEFAULT 'Lantai 1',
ADD COLUMN     "isBookable" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "qrToken" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "WorkerShift" ADD COLUMN     "dayOfWeek" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "shiftName" TEXT NOT NULL DEFAULT 'Shift 1';

-- CreateTable
CREATE TABLE "SystemSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "description" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Package" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "durationHours" INTEGER NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Package_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Room_qrToken_key" ON "Room"("qrToken");

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonitoringReport" ADD CONSTRAINT "MonitoringReport_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
