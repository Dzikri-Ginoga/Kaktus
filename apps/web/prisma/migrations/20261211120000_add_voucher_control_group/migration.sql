ALTER TYPE "RecommendationStatus" ADD VALUE 'CONTROL';

ALTER TABLE "VoucherRecommendation"
ADD COLUMN "isControlGroup" BOOLEAN NOT NULL DEFAULT false;
