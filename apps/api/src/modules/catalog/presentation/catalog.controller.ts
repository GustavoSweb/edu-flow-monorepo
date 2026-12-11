import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import {
  CatalogQuerySchema, CourseDecisionSchema, CourseInfoSchema, CourseInfoUpdateSchema, CoursePriceSchema,
  CourseRevisionSchema, CourseStructureSchema, LessonMediaSchema, SaveLessonSchema, type SessionUser,
} from "@eduflow/contracts";
import { z } from "zod";
import { openApiBody, validated } from "../../../http-validation";
import { CurrentUser, RequireRoles, SessionGuard } from "../../identity";
import { CatalogService } from "../application/catalog.service";

const uuid = new ParseUUIDPipe();
const querySchema = z.object({ page: z.coerce.number().int().min(1).max(100_000).default(1), pageSize: z.coerce.number().int().min(1).max(50).default(24) });
const many = (value: unknown) => typeof value === "string" ? [value] : value;

@ApiTags("Catálogo")
@Controller("courses")
export class PublicCatalogController {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  @Get()
  list(@Query() raw: Record<string, unknown>) {
    const { page, pageSize } = validated(querySchema, raw);
    const query = validated(CatalogQuerySchema, { ...raw, area: many(raw.area), banca: many(raw.banca), preco: many(raw.preco) });
    return this.catalog.published(query, page, pageSize);
  }

  @Get(":slug")
  detail(@Param("slug") slug: string) {
    return this.catalog.bySlug(validated(z.string().min(1).max(140), slug));
  }
}

@ApiTags("Autoria de cursos")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@RequireRoles("INSTRUCTOR")
@Controller("instructor/courses")
export class CourseAuthoringController {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  @Get()
  list(@CurrentUser() user: SessionUser) { return this.catalog.list(user.id); }

  @Post()
  @openApiBody(CourseInfoSchema)
  create(@CurrentUser() user: SessionUser, @Body() input: unknown) {
    return this.catalog.create(user.id, validated(CourseInfoSchema, input));
  }

  @Get(":id/draft")
  draft(@Param("id", uuid) id: string, @CurrentUser() user: SessionUser) { return this.catalog.owned(id, user.id); }

  @Put(":id/info")
  @openApiBody(CourseInfoUpdateSchema)
  info(@Param("id", uuid) id: string, @CurrentUser() user: SessionUser, @Body() input: unknown) {
    const { revision, ...data } = validated(CourseInfoUpdateSchema, input);
    return this.catalog.edit(id, user.id, revision, { kind: "info", data });
  }

  @Put(":id/structure")
  @openApiBody(CourseStructureSchema)
  structure(@Param("id", uuid) id: string, @CurrentUser() user: SessionUser, @Body() input: unknown) {
    const { revision, modules } = validated(CourseStructureSchema, input);
    return this.catalog.edit(id, user.id, revision, { kind: "structure", data: modules });
  }

  @Put(":id/price")
  @openApiBody(CoursePriceSchema)
  price(@Param("id", uuid) id: string, @CurrentUser() user: SessionUser, @Body() input: unknown) {
    const { revision, ...data } = validated(CoursePriceSchema, input);
    return this.catalog.edit(id, user.id, revision, { kind: "price", data });
  }

  @Get(":id/lessons/:lessonId")
  lesson(@Param("id", uuid) id: string, @Param("lessonId", uuid) lessonId: string, @CurrentUser() user: SessionUser) {
    return this.catalog.lesson(id, lessonId, user.id);
  }

  @Post(":id/lessons/:lessonId/upload")
  @openApiBody(LessonMediaSchema)
  upload(@Param("id", uuid) id: string, @Param("lessonId", uuid) lessonId: string, @CurrentUser() user: SessionUser, @Body() input: unknown) {
    return this.catalog.prepare(id, lessonId, user.id, validated(LessonMediaSchema, input).contentType);
  }

  @Put(":id/lessons/:lessonId")
  @openApiBody(SaveLessonSchema)
  saveLesson(@Param("id", uuid) id: string, @Param("lessonId", uuid) lessonId: string, @CurrentUser() user: SessionUser, @Body() input: unknown) {
    return this.catalog.saveLesson(id, lessonId, user.id, validated(SaveLessonSchema, input));
  }

  @Put(":id/submit")
  @openApiBody(CourseRevisionSchema)
  submit(@Param("id", uuid) id: string, @CurrentUser() user: SessionUser, @Body() input: unknown) {
    return this.catalog.edit(id, user.id, validated(CourseRevisionSchema, input).revision, { kind: "submit" });
  }
}

@ApiTags("Revisão de cursos")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@RequireRoles("ADMIN")
@Controller("admin/courses")
export class CourseReviewController {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  @Get()
  list() { return this.catalog.list(); }

  @Get(":id/review")
  detail(@Param("id", uuid) id: string) { return this.catalog.reviewDetail(id); }

  @Post(":id/review")
  @HttpCode(200)
  @openApiBody(CourseDecisionSchema)
  decide(@Param("id", uuid) id: string, @CurrentUser() user: SessionUser, @Body() input: unknown) {
    return this.catalog.decide(id, user.id, validated(CourseDecisionSchema, input));
  }

  @Post(":id/unpublish")
  @HttpCode(200)
  unpublish(@Param("id", uuid) id: string, @CurrentUser() user: SessionUser) {
    return this.catalog.unpublish(id, user.id);
  }
}
