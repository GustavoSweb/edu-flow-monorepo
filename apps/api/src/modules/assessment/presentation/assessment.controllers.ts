import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { QuestionCreateSchema, QuestionFiltersSchema, SaveAnswerSchema, StartAssessmentSchema, type SessionUser } from "@eduflow/contracts";
import { z } from "zod";
import { openApiBody, validated } from "../../../http-validation";
import { CurrentUser, RequireRoles, SessionGuard } from "../../identity";
import { AssessmentService } from "../application/assessment.service";

const uuid = new ParseUUIDPipe();
const pageSchema = z.coerce.number().int().min(1).max(100_000).default(1);

@ApiTags("Banco de questões")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@Controller("questions")
export class QuestionController {
  constructor(@Inject(AssessmentService) private readonly assessment: AssessmentService) {}

  @Get()
  list(@CurrentUser() user: SessionUser, @Query() query: Record<string, unknown>) {
    return this.assessment.bank(validated(QuestionFiltersSchema, query), validated(pageSchema, query.page), user.id);
  }

  @Post()
  @RequireRoles("ADMIN", "INSTRUCTOR")
  @openApiBody(QuestionCreateSchema)
  create(@CurrentUser() user: SessionUser, @Body() body: unknown) {
    return this.assessment.create(user.id, validated(QuestionCreateSchema, body));
  }
}

@ApiTags("Simulados e desempenho")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@RequireRoles("STUDENT", "INSTRUCTOR")
@Controller("me")
export class AssessmentController {
  constructor(@Inject(AssessmentService) private readonly assessment: AssessmentService) {}

  @Post("assessments")
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  @openApiBody(StartAssessmentSchema)
  start(@CurrentUser() user: SessionUser, @Body() body: unknown) {
    return this.assessment.start(user.id, validated(StartAssessmentSchema, body));
  }

  @Get("assessments/:id")
  detail(@CurrentUser() user: SessionUser, @Param("id", uuid) id: string) {
    return this.assessment.detail(user.id, id);
  }

  @Put("assessments/:id/answers/:questionId")
  @openApiBody(SaveAnswerSchema)
  answer(@CurrentUser() user: SessionUser, @Param("id", uuid) id: string, @Param("questionId", uuid) questionId: string, @Body() body: unknown) {
    return this.assessment.change(user.id, id, { questionId, selected: validated(SaveAnswerSchema, body).selected });
  }

  @Post("assessments/:id/finish")
  @HttpCode(200)
  finish(@CurrentUser() user: SessionUser, @Param("id", uuid) id: string) {
    return this.assessment.change(user.id, id);
  }

  @Get("performance")
  performance(@CurrentUser() user: SessionUser) {
    return this.assessment.performance(user.id);
  }
}
