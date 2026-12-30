-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN "quotaStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "DeletedOrder" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "orderCreatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeletedOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DeletedOrder_businessId_orderCreatedAt_idx" ON "DeletedOrder"("businessId", "orderCreatedAt");

-- AddForeignKey
ALTER TABLE "DeletedOrder" ADD CONSTRAINT "DeletedOrder_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data backfill -------------------------------------------------------------------------------
-- The quota keeps its current monthly window.
UPDATE "Subscription" SET "quotaStartedAt" = "currentPeriodStart";

-- Callback days were stored as midnight UTC+1 after Morocco went back to GMT: they would show, and
-- come back to the call queue, one day early.
UPDATE "Order"
SET "postponedUntil" = "postponedUntil" + INTERVAL '1 hour'
WHERE "postponedUntil" >= '2026-09-20 23:00:00' AND "postponedUntil"::time = '23:00:00';
