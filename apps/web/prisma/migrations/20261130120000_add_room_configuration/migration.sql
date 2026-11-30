-- CreateTable
CREATE TABLE "RoomConfiguration" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "totalCapacity" INTEGER NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomConfigurationItem" (
    "id" TEXT NOT NULL,
    "roomConfigurationId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoomConfigurationItem_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Room" ADD COLUMN "maxGuestCount" INTEGER;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN "guestCount" INTEGER;

-- AlterTable
ALTER TABLE "Package" ADD COLUMN "roomConfigurationId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "RoomConfiguration_name_key" ON "RoomConfiguration"("name");

-- CreateIndex
CREATE INDEX "RoomConfiguration_isActive_idx" ON "RoomConfiguration"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "RoomConfigurationItem_roomConfigurationId_roomId_key" ON "RoomConfigurationItem"("roomConfigurationId", "roomId");

-- CreateIndex
CREATE INDEX "RoomConfigurationItem_roomConfigurationId_idx" ON "RoomConfigurationItem"("roomConfigurationId");

-- CreateIndex
CREATE INDEX "Package_roomConfigurationId_idx" ON "Package"("roomConfigurationId");

-- AddForeignKey
ALTER TABLE "RoomConfigurationItem" ADD CONSTRAINT "RoomConfigurationItem_roomConfigurationId_fkey" FOREIGN KEY ("roomConfigurationId") REFERENCES "RoomConfiguration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomConfigurationItem" ADD CONSTRAINT "RoomConfigurationItem_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Package" ADD CONSTRAINT "Package_roomConfigurationId_fkey" FOREIGN KEY ("roomConfigurationId") REFERENCES "RoomConfiguration"("id") ON DELETE SET NULL ON UPDATE CASCADE;
