CREATE TABLE "AnalyticsSummary" (
    "month" TEXT NOT NULL,
    "summary" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "AnalyticsSummary_pkey" PRIMARY KEY ("month")
);
