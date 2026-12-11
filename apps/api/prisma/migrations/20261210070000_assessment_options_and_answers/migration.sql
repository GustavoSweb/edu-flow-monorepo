ALTER TABLE "questions" RENAME COLUMN "author_id" TO "created_by";
ALTER TABLE "questions" RENAME CONSTRAINT "questions_author_id_fkey" TO "questions_created_by_fkey";
ALTER TABLE "questions" RENAME COLUMN "explanation" TO "comment";
ALTER TABLE "questions" ALTER COLUMN "comment" DROP NOT NULL;

CREATE TABLE "question_options" (
    "id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "letter" CHAR(1) NOT NULL,
    "text" TEXT NOT NULL,
    "is_correct" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "question_options_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "question_options_letter_check" CHECK ("letter" IN ('A', 'B', 'C', 'D', 'E'))
);

CREATE UNIQUE INDEX "question_options_question_id_letter_key" ON "question_options"("question_id", "letter");
CREATE UNIQUE INDEX "question_options_question_id_id_key" ON "question_options"("question_id", "id");
CREATE UNIQUE INDEX "question_options_one_correct_idx" ON "question_options"("question_id") WHERE "is_correct";

ALTER TABLE "question_options" ADD CONSTRAINT "question_options_question_id_fkey"
    FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "question_options" ("id", "question_id", "letter", "text", "is_correct")
SELECT gen_random_uuid(), q.id, chr((64 + choice.ordinality)::int), choice.text, q.correct_index = choice.ordinality - 1
FROM "questions" q CROSS JOIN LATERAL unnest(q.options) WITH ORDINALITY AS choice(text, ordinality);

CREATE TABLE "answers" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "option_id" UUID NOT NULL,
    "is_correct" BOOLEAN NOT NULL,
    "time_spent_s" INTEGER,
    "answered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "answers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "answers_attempt_id_question_id_key" ON "answers"("attempt_id", "question_id");
CREATE INDEX "answers_student_id_answered_at_idx" ON "answers"("student_id", "answered_at");

ALTER TABLE "answers" ADD CONSTRAINT "answers_student_id_fkey"
    FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "answers" ADD CONSTRAINT "answers_attempt_id_question_id_fkey"
    FOREIGN KEY ("attempt_id", "question_id") REFERENCES "assessment_items"("attempt_id", "question_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "answers" ADD CONSTRAINT "answers_question_id_option_id_fkey"
    FOREIGN KEY ("question_id", "option_id") REFERENCES "question_options"("question_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "answers" ("id", "student_id", "attempt_id", "question_id", "option_id", "is_correct", "answered_at")
SELECT gen_random_uuid(), a.user_id, i.attempt_id, i.question_id, o.id, i.correct, i.answered_at
FROM "assessment_items" i
JOIN "assessment_attempts" a ON a.id = i.attempt_id
JOIN "question_options" o ON o.question_id = i.question_id AND o.letter = chr(65 + i.selected)
WHERE i.selected IS NOT NULL;

ALTER TABLE "assessment_items" DROP COLUMN "selected", DROP COLUMN "correct", DROP COLUMN "answered_at";
ALTER TABLE "questions" DROP COLUMN "options", DROP COLUMN "correct_index";
