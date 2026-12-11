import { Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import type { SessionUser } from "@eduflow/contracts";
import { CurrentUser, SessionGuard } from "../../identity";
import { LearningService } from "../application/learning.service";
import { ProgressService } from "../application/progress.service";

@ApiTags("Matrículas")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@Controller("me/enrollments")
export class LearningController {
  constructor(
    @Inject(LearningService) private readonly learning: LearningService,
    @Inject(ProgressService) private readonly progress: ProgressService,
  ) {}

  @Get()
  list(@CurrentUser() user: SessionUser) { return this.learning.list(user.id); }

  @Get(":slug")
  course(@CurrentUser() user: SessionUser, @Param("slug") slug: string) {
    return this.learning.course(user.id, slug);
  }

  @Get(":slug/lessons/:lessonId")
  lesson(@CurrentUser() user: SessionUser, @Param("slug") slug: string, @Param("lessonId", new ParseUUIDPipe()) lessonId: string) {
    return this.learning.lesson(user.id, slug, lessonId);
  }

  @Post(":slug/lessons/:lessonId/complete")
  @HttpCode(200)
  complete(@CurrentUser() user: SessionUser, @Param("slug") slug: string, @Param("lessonId", new ParseUUIDPipe()) lessonId: string) {
    return this.progress.complete(user.id, slug, lessonId);
  }
}
