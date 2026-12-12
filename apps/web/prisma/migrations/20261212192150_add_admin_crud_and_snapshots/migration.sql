-- AlterEnum
ALTER TYPE "BookingEventType" ADD VALUE 'PAYMENT_REVERSED';

-- AlterTable
ALTER TABLE "BookingRoom" ADD COLUMN     "hourlyRate" INTEGER;

-- Backfill BookingRoom.hourlyRate dari Room.hourlyRate saat ini tanpa mengubah total booking lama
UPDATE "BookingRoom" br
SET "hourlyRate" = r."hourlyRate"
FROM "Room" r
WHERE r.id = br."roomId" AND br."hourlyRate" IS NULL;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "isReversal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "reversedPaymentId" TEXT;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "voidReason" TEXT,
ADD COLUMN     "voidedAt" TIMESTAMP(3),
ADD COLUMN     "voidedById" TEXT;

-- CreateIndex
CREATE INDEX "Booking_createdAt_idx" ON "Booking"("createdAt");

-- CreateIndex
CREATE INDEX "MenuItem_isAvailable_category_name_idx" ON "MenuItem"("isAvailable", "category", "name");

-- CreateIndex
CREATE INDEX "Payment_status_createdAt_idx" ON "Payment"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Sale_voidedAt_createdAt_idx" ON "Sale"("voidedAt", "createdAt");

-- CreateIndex
CREATE INDEX "WorkerShift_roomId_startsAt_endsAt_idx" ON "WorkerShift"("roomId", "startsAt", "endsAt");

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
