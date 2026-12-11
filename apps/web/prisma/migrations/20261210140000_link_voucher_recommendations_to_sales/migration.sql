ALTER TABLE "VoucherRecommendation" ALTER COLUMN "tierId" DROP NOT NULL;
ALTER TABLE "VoucherRecommendation" ADD COLUMN "saleId" TEXT;
CREATE UNIQUE INDEX "VoucherRecommendation_saleId_key" ON "VoucherRecommendation"("saleId");
CREATE INDEX "VoucherRecommendation_saleId_idx" ON "VoucherRecommendation"("saleId");
ALTER TABLE "VoucherRecommendation" ADD CONSTRAINT "VoucherRecommendation_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE;
