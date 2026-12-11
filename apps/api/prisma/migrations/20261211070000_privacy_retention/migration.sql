CREATE TYPE "PrivacyRetentionTarget" AS ENUM ('BACKUP', 'SMTP', 'STRIPE');
CREATE TYPE "PrivacyRetentionOutcome" AS ENUM ('DISCARDED', 'NOT_FOUND', 'REQUIRED_RETENTION');

CREATE TABLE "privacy_retention_tasks" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "target" "PrivacyRetentionTarget" NOT NULL,
    "references" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "outcome" "PrivacyRetentionOutcome",
    "evidence" VARCHAR(120),
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    CONSTRAINT "privacy_retention_tasks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "privacy_retention_tasks_due_at_id_idx" ON "privacy_retention_tasks"("due_at", "id");
CREATE UNIQUE INDEX "privacy_retention_tasks_request_id_target_key" ON "privacy_retention_tasks"("request_id", "target");
ALTER TABLE "privacy_retention_tasks" ADD CONSTRAINT "privacy_retention_tasks_request_id_fkey"
    FOREIGN KEY ("request_id") REFERENCES "privacy_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
