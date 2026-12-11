import { Inject, Injectable } from "@nestjs/common";
import type { AssessmentDto, AssessmentPerformanceDto, NewQuestion, QuestionFilters, QuestionSummaryDto, StartAssessment } from "@eduflow/contracts";
import { Prisma, type Question } from "../../../generated/prisma/client";
import { PrismaService } from "../../../prisma";
import { AssessmentError, endedAt, percentage } from "../domain/assessment";

const include = {
  items: { orderBy: { position: "asc" }, include: { answer: true, question: { include: { options: { orderBy: { letter: "asc" } } } } } },
} satisfies Prisma.AssessmentAttemptInclude;
type Attempt = Prisma.AssessmentAttemptGetPayload<{ include: typeof include }>;
const notFound = () => new AssessmentError("ASSESSMENT_NOT_FOUND", "Questão ou sessão indisponível.");
const letters = ["A", "B", "C", "D", "E"];
const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

function summary(q: Question): QuestionSummaryDto {
  const { id, board, organ, role, discipline, topic, year, statement, sourceUrl } = q;
  return { id, board, organ, role, discipline, topic, year, statement, sourceUrl };
}

function score(attempt: Attempt) {
  const total = attempt.items.length;
  const answered = attempt.items.filter((item) => item.answer !== null).length;
  const correct = attempt.items.filter((item) => item.answer?.correct).length;
  return { total, answered, correct, score: percentage(correct, total) };
}

function view(attempt: Attempt, now = new Date()): AssessmentDto {
  const finishedAt = endedAt(attempt, now);
  return {
    id: attempt.id, mode: attempt.mode, startedAt: attempt.startedAt.toISOString(),
    expiresAt: attempt.expiresAt?.toISOString() ?? null, finishedAt: finishedAt?.toISOString() ?? null,
    serverNow: now.toISOString(),
    items: attempt.items.map(({ question, answer }) => ({
      ...summary(question), code: question.code, options: question.options.map(({ text }) => text),
      selected: answer ? question.options.findIndex(({ id }) => id === answer.optionId) : null,
      feedback: finishedAt || (attempt.mode === "PRACTICE" && answer)
        ? { correctIndex: question.options.findIndex(({ correct }) => correct), explanation: question.explanation ?? "", correct: answer?.correct === true }
        : null,
    })),
    result: finishedAt ? score(attempt) : null,
  };
}

function filtersSql({ q, board, discipline, topic, year }: QuestionFilters) {
  const parts = [
    ...(board ? [Prisma.sql`exam_board ILIKE ${escapeLike(board)}`] : []),
    ...(discipline ? [Prisma.sql`discipline ILIKE ${escapeLike(discipline)}`] : []),
    ...(topic ? [Prisma.sql`subject ILIKE ${escapeLike(topic)}`] : []),
    ...(year ? [Prisma.sql`year = ${year}`] : []),
  ];
  if (q) {
    const term = `%${escapeLike(q)}%`;
    parts.push(Prisma.sql`(statement ILIKE ${term} OR subject ILIKE ${term} OR agency ILIKE ${term} OR discipline ILIKE ${term})`);
  }
  return parts.length ? Prisma.sql`WHERE ${Prisma.join(parts, " AND ")}` : Prisma.empty;
}

@Injectable()
export class AssessmentService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async create(authorId: string, { options, correctIndex, ...data }: NewQuestion) {
    return summary(await this.db.question.create({ data: {
      ...data, authorId,
      options: { create: options.map((text, index) => ({ text, letter: letters[index]!, correct: index === correctIndex })) },
    } }));
  }

  async bank(filters: QuestionFilters, page: number, userId?: string) {
    const where = filtersSql(filters);
    const offset = (page - 1) * 20;
    const [rows, [count], facetRows] = await this.db.$transaction([
      this.db.$queryRaw<QuestionSummaryDto[]>`
        SELECT id, exam_board AS board, agency AS organ, position AS role, discipline, subject AS topic, year,
               statement, source_url AS "sourceUrl"
        FROM questions ${where} ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET ${offset}
      `,
      this.db.$queryRaw<Array<{ count: number }>>`SELECT count(*)::int AS count FROM questions ${where}`,
      this.db.$queryRaw<Array<{ board: string; discipline: string; topic: string | null; year: number }>>`
        SELECT DISTINCT exam_board AS board, discipline, subject AS topic, year FROM questions
      `,
    ], { isolationLevel: "RepeatableRead" });
    let latest = new Map<string, boolean>();
    if (userId && rows.length) {
      const answers = await this.db.$queryRaw<Array<{ id: string; correct: boolean }>>`
        SELECT DISTINCT ON (i.question_id) i.question_id AS id, i.is_correct AS correct
        FROM answers i JOIN assessment_attempts a ON a.id = i.attempt_id
        WHERE i.student_id = ${userId}::uuid AND i.question_id IN (${Prisma.join(rows.map(({ id }) => Prisma.sql`${id}::uuid`))})
          AND (a.mode = 'PRACTICE' OR a.finished_at IS NOT NULL OR a.expires_at <= NOW())
        ORDER BY i.question_id, i.answered_at DESC, a.id DESC
      `;
      latest = new Map(answers.map(({ id, correct }) => [id, correct]));
    }
    const values = (key: "board" | "discipline" | "topic") => [...new Set(facetRows.map((row) => row[key]).filter((s): s is string => Boolean(s)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    return {
      items: rows.map((row) => ({
        ...row, ...(latest.has(row.id) && { lastResult: latest.get(row.id) ? "RIGHT" as const : "WRONG" as const }),
      })),
      page, total: count?.count ?? 0,
      facets: { boards: values("board"), disciplines: values("discipline"), topics: values("topic"), years: [...new Set(facetRows.map(({ year }) => year))].sort((a, b) => b - a) },
    };
  }

  async start(userId: string, input: StartAssessment) {
    const questionId = input.mode === "PRACTICE" ? input.questionId : undefined;
    const questions = questionId
      ? await this.db.question.findMany({ where: { id: questionId }, select: { id: true } })
      : await this.db.$queryRaw<Array<{ id: string }>>`SELECT id FROM questions ${filtersSql(input.filters)} ORDER BY random() LIMIT ${input.count}`;
    if (questionId && !questions.length) throw notFound();
    if (!questionId && questions.length < input.count) {
      throw new AssessmentError("INSUFFICIENT_QUESTIONS", `Os filtros retornaram ${questions.length} questões. Reduza a quantidade ou ajuste os filtros.`);
    }
    const startedAt = new Date();
    const attempt = await this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR SHARE`;
      if (!await db.user.findFirst({ where: { id: userId, blockedAt: null }, select: { id: true } })) throw notFound();
      return db.assessmentAttempt.create({
      data: {
        userId, mode: input.mode, startedAt,
        expiresAt: input.mode === "MOCK" ? new Date(startedAt.getTime() + input.minutes * 60_000) : null,
        items: { create: questions.map(({ id }, position) => ({ questionId: id, position })) },
      },
        include,
      });
    });
    return view(attempt);
  }

  async detail(userId: string, id: string) {
    const attempt = await this.db.assessmentAttempt.findFirst({ where: { id, userId }, include });
    if (!attempt) throw notFound();
    return view(attempt);
  }

  async change(userId: string, id: string, answer?: { questionId: string; selected: number }) {
    return this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM assessment_attempts WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
      const attempt = await db.assessmentAttempt.findFirst({ where: { id, userId }, include });
      if (!attempt) throw notFound();
      const now = new Date();
      if (endedAt(attempt, now)) return view(attempt, now);
      if (!answer) {
        return view(await db.assessmentAttempt.update({ where: { id }, data: { finishedAt: now }, include }), now);
      }
      const item = attempt.items.find(({ questionId }) => questionId === answer.questionId);
      const option = item?.question.options[answer.selected];
      if (!item || !option) throw notFound();
      if (item.answer?.optionId === option.id) return view(attempt, now);
      if (attempt.mode === "PRACTICE" && item.answer) {
        throw new AssessmentError("ASSESSMENT_CONFLICT", "A questão já foi corrigida nesta prática.");
      }
      const selection = { optionId: option.id, correct: option.correct, answeredAt: now };
      await db.answer.upsert({
        where: { attemptId_questionId: { attemptId: id, questionId: answer.questionId } },
        create: { attemptId: id, questionId: answer.questionId, studentId: userId, ...selection },
        update: selection,
      });
      const practiceFinished = attempt.mode === "PRACTICE" && attempt.items.every((entry) => entry.questionId === answer.questionId || entry.answer !== null);
      const saved = await db.assessmentAttempt.update({
        where: { id }, data: { ...(practiceFinished && { finishedAt: now }) }, include,
      });
      return view(saved, now);
    });
  }

  async performance(userId: string): Promise<AssessmentPerformanceDto> {
    const now = new Date();
    const since = new Date(now.getTime() - 30 * 86_400_000);
    const [stats, attempts, completedMocks] = await this.db.$transaction([
      this.db.$queryRaw<Array<{ kind: string; label: string | null; answered: number; correct: number }>>`
        WITH answers AS (
          SELECT q.exam_board AS board, q.discipline, COALESCE(NULLIF(q.subject, ''), q.discipline) AS topic, i.is_correct AS correct
          FROM answers i JOIN assessment_attempts a ON a.id = i.attempt_id JOIN questions q ON q.id = i.question_id
          WHERE i.student_id = ${userId}::uuid AND i.answered_at >= ${since}
            AND (a.mode = 'PRACTICE' OR a.finished_at IS NOT NULL OR a.expires_at <= ${now})
        )
        SELECT CASE WHEN GROUPING(board) = 0 THEN 'board' WHEN GROUPING(discipline) = 0 THEN 'discipline'
                    WHEN GROUPING(topic) = 0 THEN 'topic' ELSE 'all' END AS kind,
          COALESCE(board, discipline, topic) AS label, count(*)::int AS answered,
          (count(*) FILTER (WHERE correct))::int AS correct
        FROM answers GROUP BY GROUPING SETS ((board), (discipline), (topic), ())
      `,
      this.db.assessmentAttempt.findMany({ where: { userId }, take: 10, orderBy: [{ startedAt: "desc" }, { id: "desc" }], include }),
      this.db.assessmentAttempt.count({ where: { userId, mode: "MOCK", OR: [
        { finishedAt: { gte: since } }, { finishedAt: null, expiresAt: { gte: since, lte: now } },
      ] } }),
    ], { isolationLevel: "RepeatableRead" });
    const aggregate = stats.find(({ kind }) => kind === "all");
    const groups = (kind: string) => stats.filter((row) => row.kind === kind && row.label !== null)
      .sort((a, b) => b.answered - a.answered || a.label!.localeCompare(b.label!, "pt-BR"))
      .map(({ label, answered, correct }) => ({ label: label!, answered, correct, rate: percentage(correct, answered) }));
    const [weakest] = groups("topic").sort((a, b) => (b.answered - b.correct) - (a.answered - a.correct));
    return {
      answered: aggregate?.answered ?? 0, correct: aggregate?.correct ?? 0,
      rate: percentage(aggregate?.correct ?? 0, aggregate?.answered ?? 0), completedMocks,
      byDiscipline: groups("discipline"), byBoard: groups("board"),
      review: weakest && weakest.answered > weakest.correct ? { label: weakest.label, errors: weakest.answered - weakest.correct } : null,
      recent: attempts.map((attempt) => {
        const finished = endedAt(attempt, now);
        const result = score(attempt);
        return { id: attempt.id, mode: attempt.mode, answered: result.answered, total: result.total, finishedAt: finished?.toISOString() ?? null, score: finished ? result.score : null };
      }),
    };
  }
}
