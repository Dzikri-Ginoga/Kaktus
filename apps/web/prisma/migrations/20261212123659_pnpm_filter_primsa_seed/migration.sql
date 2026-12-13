-- DropForeignKey
ALTER TABLE "VoucherRecommendation" DROP CONSTRAINT "VoucherRecommendation_tierId_fkey";

-- DropIndex
DROP INDEX "VoucherRecommendation_saleId_idx";

-- AddForeignKey
ALTER TABLE "VoucherRecommendation" ADD CONSTRAINT "VoucherRecommendation_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "VoucherTier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
