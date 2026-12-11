-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "adjustment_payout_id" UUID,
ADD COLUMN     "vendor_adjustment_paise" INTEGER NOT NULL DEFAULT 0;
