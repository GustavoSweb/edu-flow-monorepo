import { Body, ConflictException, Controller, Get, Inject, Module, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { CodeSubmissionSchema, PracticeExerciseSchema, type CodeSubmissionDto, type SessionUser } from "@eduflow/contracts";
import type { CodeSubmission, Prisma } from "../../generated/prisma/client";
import { openApiBody, validated } from "../../http-validation";
import { PrismaService } from "../../prisma";
import { CurrentUser, IdentityModule, RequireRoles, SessionGuard } from "../identity";

function submissionDto(row: CodeSubmission): CodeSubmissionDto {
  const { id, code, status, testsPassed, testsTotal, stdout, stderr, durationMs, executedAt } = row;
  return { id, code, result: { status, testsPassed, testsTotal, stdout, stderr, durationMs }, executedAt: executedAt.toISOString() };
}

async function exerciseFor(db: Prisma.TransactionClient, studentId: string, slug: string, lessonId: string) {
  const course = await db.course.findUnique({ where: { slug }, select: { id: true } });
  if (!course) throw new NotFoundException("Exercício indisponível.");
  const enrollments = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM enrollments WHERE user_id = ${studentId}::uuid AND course_id = ${course.id}::uuid
      AND revoked_at IS NULL AND access_until > now()
    ORDER BY access_until DESC, id ASC LIMIT 1 FOR SHARE
  `;
  if (!enrollments.length) throw new NotFoundException("Exercício indisponível.");
  const lesson = await db.lesson.findFirst({ where: { id: lessonId, kind: "CODE", module: { courseId: course.id } },
    select: { practice: true } });
  const exercise = PracticeExerciseSchema.safeParse(lesson?.practice);
  if (!exercise.success) throw new NotFoundException("Exercício indisponível.");
  return exercise.data;
}

@ApiTags("Prática de código")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@RequireRoles("STUDENT", "INSTRUCTOR", "ADMIN")
@Controller("me/enrollments/:slug/lessons/:lessonId/submissions")
class PracticeController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get()
  list(@CurrentUser() user: SessionUser, @Param("slug") slug: string, @Param("lessonId", ParseUUIDPipe) lessonId: string) {
    return this.db.$transaction(async (db) => {
      await exerciseFor(db, user.id, slug, lessonId);
      const rows = await db.codeSubmission.findMany({ where: { studentId: user.id, lessonId }, take: 20,
        orderBy: [{ executedAt: "desc" }, { id: "desc" }] });
      return rows.map(submissionDto);
    });
  }

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 25 } })
  @openApiBody(CodeSubmissionSchema)
  save(@CurrentUser() user: SessionUser, @Param("slug") slug: string, @Param("lessonId", ParseUUIDPipe) lessonId: string, @Body() body: unknown) {
    const { id, code, result } = validated(CodeSubmissionSchema, body);
    return this.db.$transaction(async (db) => {
      const exercise = await exerciseFor(db, user.id, slug, lessonId);
      if (result.testsTotal !== exercise.tests.length) throw new ConflictException("Os testes mudaram. Recarregue esta aula.");
      await db.codeSubmission.createMany({
        data: { id, studentId: user.id, lessonId, code, ...result, passed: result.status === "PASSED" },
        skipDuplicates: true,
      });
      const row = await db.codeSubmission.findFirst({ where: { id, studentId: user.id, lessonId } });
      if (!row) throw new ConflictException("Identificador da submissão em uso.");
      return submissionDto(row);
    });
  }
}

@Module({ imports: [IdentityModule], controllers: [PracticeController] })
export class PracticeModule {}
