-- CreateEnum
CREATE TYPE "AssessmentMode" AS ENUM ('PRACTICE', 'MOCK');

-- CreateTable
CREATE TABLE "questions" (
    "id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "exam_board" VARCHAR(60) NOT NULL,
    "agency" VARCHAR(80) NOT NULL,
    "position" VARCHAR(120),
    "discipline" VARCHAR(80) NOT NULL,
    "subject" VARCHAR(120),
    "year" INTEGER NOT NULL,
    "statement" TEXT NOT NULL,
    "code" TEXT,
    "options" TEXT[],
    "correct_index" INTEGER NOT NULL,
    "explanation" TEXT NOT NULL,
    "source_url" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_attempts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "mode" "AssessmentMode" NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "assessment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_items" (
    "attempt_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "selected" INTEGER,
    "correct" BOOLEAN,
    "answered_at" TIMESTAMPTZ(3),

    CONSTRAINT "assessment_items_pkey" PRIMARY KEY ("attempt_id","question_id")
);

-- CreateIndex
CREATE INDEX "questions_exam_board_discipline_year_idx" ON "questions"("exam_board", "discipline", "year");

-- CreateIndex
CREATE INDEX "questions_created_at_id_idx" ON "questions"("created_at", "id");

-- CreateIndex
CREATE INDEX "assessment_attempts_user_id_started_at_idx" ON "assessment_attempts"("user_id", "started_at");

-- CreateIndex
CREATE INDEX "assessment_items_question_id_idx" ON "assessment_items"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "assessment_items_attempt_id_position_key" ON "assessment_items"("attempt_id", "position");

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_items" ADD CONSTRAINT "assessment_items_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "assessment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_items" ADD CONSTRAINT "assessment_items_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

