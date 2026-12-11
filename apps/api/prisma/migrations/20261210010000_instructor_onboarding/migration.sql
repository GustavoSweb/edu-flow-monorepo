-- CreateEnum
CREATE TYPE "InstructorApplicationStatus" AS ENUM ('REVIEW', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "instructor_applications" (
    "id" UUID NOT NULL,
    "applicant_id" UUID NOT NULL,
    "reviewer_id" UUID,
    "area" TEXT NOT NULL,
    "boards" TEXT[],
    "experience" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "sample_key" TEXT NOT NULL,
    "sample_file" TEXT NOT NULL,
    "sample_seconds" INTEGER NOT NULL,
    "status" "InstructorApplicationStatus" NOT NULL DEFAULT 'REVIEW',
    "terms_accepted_at" TIMESTAMPTZ(3) NOT NULL,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),
    "reason" TEXT,

    CONSTRAINT "instructor_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "instructor_applications_sample_key_key" ON "instructor_applications"("sample_key");

-- CreateIndex
CREATE INDEX "instructor_applications_applicant_id_submitted_at_idx" ON "instructor_applications"("applicant_id", "submitted_at");

-- CreateIndex
CREATE INDEX "instructor_applications_status_submitted_at_idx" ON "instructor_applications"("status", "submitted_at");

-- AddForeignKey
ALTER TABLE "instructor_applications" ADD CONSTRAINT "instructor_applications_applicant_id_fkey" FOREIGN KEY ("applicant_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instructor_applications" ADD CONSTRAINT "instructor_applications_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

