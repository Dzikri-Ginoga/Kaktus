-- CreateEnum
CREATE TYPE "FnbServiceMode" AS ENUM ('NONE', 'QR_TABLE', 'FULL_SERVICE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BookingEventType" ADD VALUE 'HOLD_EXTENDED';
ALTER TYPE "BookingEventType" ADD VALUE 'PAYMENT_RECORDED';
ALTER TYPE "BookingEventType" ADD VALUE 'REFUNDED';

-- AlterEnum
ALTER TYPE "PointReason" ADD VALUE 'BOOKING_CONFIRMED';

-- DropForeignKey
ALTER TABLE "VoucherRecommendation" DROP CONSTRAINT "VoucherRecommendation_tierId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "VoucherRecommendation_saleId_idx";

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "fnbServiceMode" "FnbServiceMode" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "fnbSubtotal" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "paidTotal" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "refundAmount" INTEGER,
ADD COLUMN     "refundReason" TEXT,
ADD COLUMN     "refundedAt" TIMESTAMP(3),
ADD COLUMN     "serviceCharge" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "FnbPackage" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "menuNotes" TEXT,
    "pricePerPerson" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FnbPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingFnbItem" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "fnbPackageId" TEXT,
    "itemName" TEXT NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookingFnbItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FnbPackage_name_key" ON "FnbPackage"("name");

-- CreateIndex
CREATE INDEX "BookingFnbItem_bookingId_idx" ON "BookingFnbItem"("bookingId");

-- CreateIndex
CREATE INDEX "BookingFnbItem_fnbPackageId_idx" ON "BookingFnbItem"("fnbPackageId");

-- AddForeignKey
ALTER TABLE "BookingFnbItem" ADD CONSTRAINT "BookingFnbItem_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingFnbItem" ADD CONSTRAINT "BookingFnbItem_fnbPackageId_fkey" FOREIGN KEY ("fnbPackageId") REFERENCES "FnbPackage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoucherRecommendation" ADD CONSTRAINT "VoucherRecommendation_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "VoucherTier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
