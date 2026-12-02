/*
  Warnings:

  - A unique constraint covering the columns `[bookingId,reason]` on the table `PointLedger` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[saleId,reason]` on the table `PointLedger` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "RecommendationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
ALTER TYPE "PointReason" ADD VALUE 'SALE_COMPLETED';

-- AlterTable
ALTER TABLE "PointLedger" ADD COLUMN     "saleId" TEXT;

-- CreateTable
CREATE TABLE "VoucherRecommendation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tierId" TEXT NOT NULL,
    "segmentLabel" TEXT NOT NULL,
    "predictedBehavior" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "modelName" TEXT,
    "status" "RecommendationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "adminNotes" TEXT,
    "redemptionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoucherRecommendation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VoucherRecommendation_redemptionId_key" ON "VoucherRecommendation"("redemptionId");

-- CreateIndex
CREATE INDEX "VoucherRecommendation_status_createdAt_idx" ON "VoucherRecommendation"("status", "createdAt");

-- CreateIndex
CREATE INDEX "VoucherRecommendation_userId_createdAt_idx" ON "VoucherRecommendation"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PointLedger_saleId_idx" ON "PointLedger"("saleId");

-- CreateIndex
CREATE UNIQUE INDEX "PointLedger_bookingId_reason_key" ON "PointLedger"("bookingId", "reason");

-- CreateIndex
CREATE UNIQUE INDEX "PointLedger_saleId_reason_key" ON "PointLedger"("saleId", "reason");

-- CreateIndex
CREATE INDEX "SaleItem_menuItemId_idx" ON "SaleItem"("menuItemId");

-- AddForeignKey
ALTER TABLE "PointLedger" ADD CONSTRAINT "PointLedger_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoucherRecommendation" ADD CONSTRAINT "VoucherRecommendation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoucherRecommendation" ADD CONSTRAINT "VoucherRecommendation_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "VoucherTier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoucherRecommendation" ADD CONSTRAINT "VoucherRecommendation_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoucherRecommendation" ADD CONSTRAINT "VoucherRecommendation_redemptionId_fkey" FOREIGN KEY ("redemptionId") REFERENCES "VoucherRedemption"("id") ON DELETE SET NULL ON UPDATE CASCADE;
