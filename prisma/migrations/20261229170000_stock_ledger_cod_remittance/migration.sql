-- CreateEnum
CREATE TYPE "StockMovementReason" AS ENUM ('ORDER', 'CANCELLATION', 'RETURN', 'ORDER_EDIT', 'ORDER_DELETED', 'ADJUSTMENT');

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "activeBusinessId" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "codRemittanceId" TEXT,
ADD COLUMN     "deliveryCost" INTEGER,
ADD COLUMN     "postponedUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "stockTaken" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "DeliveryConfiguration" ADD COLUMN     "deliveryCost" INTEGER,
ADD COLUMN     "remitsCod" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "returnCost" INTEGER;

-- CreateTable
CREATE TABLE "CodRemittance" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "deliveryConfigId" TEXT,
    "carrierName" TEXT NOT NULL,
    "reference" TEXT,
    "expectedAmount" INTEGER NOT NULL,
    "receivedAmount" INTEGER NOT NULL,
    "note" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodRemittance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "reason" "StockMovementReason" NOT NULL,
    "delta" INTEGER NOT NULL,
    "balance" INTEGER NOT NULL,
    "orderId" TEXT,
    "orderReference" TEXT,
    "note" TEXT,
    "actorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CodRemittance_businessId_receivedAt_idx" ON "CodRemittance"("businessId", "receivedAt");

-- CreateIndex
CREATE INDEX "StockMovement_businessId_createdAt_idx" ON "StockMovement"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_productId_createdAt_idx" ON "StockMovement"("productId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_businessId_codCollectedAt_idx" ON "Order"("businessId", "codCollectedAt");

-- CreateIndex
CREATE INDEX "Order_codRemittanceId_idx" ON "Order"("codRemittanceId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_codRemittanceId_fkey" FOREIGN KEY ("codRemittanceId") REFERENCES "CodRemittance"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodRemittance" ADD CONSTRAINT "CodRemittance_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodRemittance" ADD CONSTRAINT "CodRemittance_deliveryConfigId_fkey" FOREIGN KEY ("deliveryConfigId") REFERENCES "DeliveryConfiguration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Data backfill -------------------------------------------------------------------------------
-- Open orders are assumed to have taken their stock, as the previous code always gave it back.
UPDATE "OrderItem" AS i
SET "stockTaken" = i."quantity"
FROM "Order" AS o
WHERE o."id" = i."orderId"
  AND i."productId" IS NOT NULL
  AND o."status" NOT IN ('CANCELLED', 'RETURNED');