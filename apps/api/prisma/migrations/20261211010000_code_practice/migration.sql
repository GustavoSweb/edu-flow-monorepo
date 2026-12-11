-- CreateEnum
CREATE TYPE "CodeRunStatus" AS ENUM ('PASSED', 'FAILED', 'ERROR', 'TIMEOUT');

-- AlterEnum
ALTER TYPE "LessonKind" ADD VALUE 'CODE';

-- AlterTable
ALTER TABLE "lessons" ADD COLUMN     "practice" JSONB;

-- CreateTable
CREATE TABLE "code_submissions" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "tests_passed" INTEGER NOT NULL,
    "tests_total" INTEGER NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "status" "CodeRunStatus" NOT NULL,
    "stdout" TEXT NOT NULL,
    "stderr" TEXT NOT NULL,
    "duration_ms" INTEGER NOT NULL,
    "executed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "code_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "code_submissions_student_id_lesson_id_executed_at_idx" ON "code_submissions"("student_id", "lesson_id", "executed_at");

-- AddForeignKey
ALTER TABLE "code_submissions" ADD CONSTRAINT "code_submissions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "code_submissions" ADD CONSTRAINT "code_submissions_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

