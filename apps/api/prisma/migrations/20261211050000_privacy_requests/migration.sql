-- CreateEnum
CREATE TYPE "PrivacyState" AS ENUM ('REQUESTED', 'IN_REVIEW', 'COMPLETED', 'DENIED', 'CANCELED');

-- CreateTable
CREATE TABLE "privacy_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "reviewer_id" UUID,
    "status" "PrivacyState" NOT NULL DEFAULT 'REQUESTED',
    "note" TEXT,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "privacy_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "privacy_requests_user_id_requested_at_id_idx" ON "privacy_requests"("user_id", "requested_at", "id");

-- CreateIndex
CREATE INDEX "privacy_requests_status_requested_at_id_idx" ON "privacy_requests"("status", "requested_at", "id");

-- AddForeignKey
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

