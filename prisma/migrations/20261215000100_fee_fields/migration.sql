-- The earlier SQL snapshot already had the portal models. Sites bootstrapped
-- from that snapshot can apply these additions after baselining the portal.
BEGIN;

ALTER TABLE "FeeStructure"
    ADD COLUMN IF NOT EXISTS "classGroup" TEXT NOT NULL DEFAULT 'General',
    ALTER COLUMN "monthlyFee" SET DEFAULT 1500,
    ADD COLUMN IF NOT EXISTS "admissionFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS "examFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS "labFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS "sportsFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS "lateFine" DECIMAL(10,2) NOT NULL DEFAULT 100;

ALTER TABLE "StudentFeeRecord"
    ADD COLUMN IF NOT EXISTS "adjustmentReason" TEXT,
    ADD COLUMN IF NOT EXISTS "adjustedBy" INTEGER,
    ADD COLUMN IF NOT EXISTS "adjustedAt" TIMESTAMP(3);

COMMIT;
