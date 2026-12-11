-- AlterEnum
ALTER TYPE "PrivacyState" ADD VALUE 'ERASING';

-- AlterTable
ALTER TABLE "privacy_requests" ADD COLUMN     "next_erasure_at" TIMESTAMPTZ(3),
ADD COLUMN     "storage_keys" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "erased_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "privacy_requests_status_next_erasure_at_idx" ON "privacy_requests"("status", "next_erasure_at");

