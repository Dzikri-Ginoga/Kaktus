-- CreateIndex
CREATE INDEX IF NOT EXISTS "User_role_isActive_idx" ON "User"("role", "isActive");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Booking_startsAt_idx" ON "Booking"("startsAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "VoucherRedemption_userId_status_idx" ON "VoucherRedemption"("userId", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Review_isPublished_createdAt_idx" ON "Review"("isPublished", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Review_isPublished_category_createdAt_idx" ON "Review"("isPublished", "category", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Review_menuName_isPublished_idx" ON "Review"("menuName", "isPublished");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Review_userId_idx" ON "Review"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MonitoringReport_createdAt_idx" ON "MonitoringReport"("createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MonitoringReport_verifiedAt_idx" ON "MonitoringReport"("verifiedAt");
