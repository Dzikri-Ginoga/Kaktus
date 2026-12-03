-- AlterTable
ALTER TABLE "Room" ADD COLUMN "images" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "RoomConfiguration" ADD COLUMN "imageUrl" TEXT,
ADD COLUMN "images" TEXT[] DEFAULT ARRAY[]::TEXT[];
