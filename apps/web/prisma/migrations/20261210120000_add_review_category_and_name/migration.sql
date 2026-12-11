ALTER TABLE "Review" ADD COLUMN "reviewerName" TEXT;
ALTER TABLE "Review" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'menu';
UPDATE "Review" SET "category" = CASE WHEN "bookingId" IS NOT NULL THEN 'ruangan' ELSE 'menu' END;
