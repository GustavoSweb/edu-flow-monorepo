import { Inject, Injectable, Logger } from "@nestjs/common";
import { COURSE_AREAS, EXAM_BOARDS, PracticeExerciseSchema, type CourseCardDto, type CourseDetails, type CourseDraftDto, type CourseReviewDto, type LessonDraftDto } from "@eduflow/contracts";
import {
  CatalogError, CourseRepository, LessonStorage, assertRevision, canPublish, courseNotFound, lessonMediaType,
  type CourseInfo, type CourseRecord, type Decision, type Edit, type LessonInput, type LessonMedia, type LessonRecord, type PublishedCourse,
} from "../domain/course";

function card(course: CourseRecord): CourseCardDto {
  return {
    id: course.id, slug: course.slug, title: course.title, status: course.status, instructor: course.owner.name,
    area: course.area, examBoard: course.examBoard, modulesCount: course.modules.length,
    lessonsCount: course.modules.reduce((count, module) => count + module.lessons.length, 0), reviewComment: course.reviewComment,
  };
}

function publicCourse(course: PublishedCourse): CourseDetails {
  const { id, slug, title } = course;
  return {
    id, slug, title, modulesCount: course.modules.length,
    lessonsCount: course.modules.reduce((count, module) => count + module.lessons.length, 0),
    subtitle: course.subtitle, audience: course.audience, description: course.description, instructorName: course.owner.name,
    area: COURSE_AREAS.find((area) => area === course.area) ?? "Outras áreas", examBoard: EXAM_BOARDS.find((board) => board === course.examBoard) ?? "",
    hours: course.hours, priceCents: course.priceCents!, monthlyPriceCents: course.monthlyPriceCents, questionsCount: 0, mockExamsCount: 0,
    hasCodePractice: course.modules.some(({ lessons }) => lessons.some(({ kind }) => kind === "CODE")),
    modules: course.modules.map(({ title, lessons }) => ({ title, lessonsCount: lessons.length, questionsCount: 0 })),
  };
}

function lessonDto({ id, title, kind, description, content, practice, freePreview, allowDownload, assetName }: LessonRecord): LessonDraftDto {
  return { id, title, kind, description, content, freePreview, allowDownload, assetName: assetName ?? undefined,
    practice: kind === "CODE" ? PracticeExerciseSchema.safeParse(practice).data : undefined };
}

function draft(course: CourseRecord): CourseDraftDto {
  const { id, title, subtitle, description, audience, hours, priceCents, installments, status, revision, reviewComment } = course;
  return {
    id, title, subtitle, description, audience, hours, priceCents, installments, monthlyPriceCents: course.monthlyPriceCents, status, revision, reviewComment,
    area: COURSE_AREAS.find((area) => area === course.area) ?? "Outras áreas", examBoard: EXAM_BOARDS.find((board) => board === course.examBoard) ?? "",
    modules: course.modules.map((module) => ({ id: module.id, title: module.title, lessons: module.lessons.map(lessonDto) })),
  };
}

@Injectable()
export class CatalogService {
  private readonly logger = new Logger(CatalogService.name);

  constructor(
    @Inject(CourseRepository) private readonly courses: CourseRepository,
    @Inject(LessonStorage) private readonly storage: LessonStorage,
  ) {}

  async create(ownerId: string, data: CourseInfo) {
    return draft(await this.courses.create(ownerId, data));
  }

  async list(ownerId?: string) {
    return (await this.courses.list(ownerId)).map(card);
  }

  async owned(id: string, ownerId: string) {
    return draft(await this.load(id, ownerId));
  }

  async lesson(id: string, lessonId: string, ownerId: string) {
    return this.withAsset(this.findLesson(await this.load(id, ownerId), lessonId));
  }

  async edit(id: string, ownerId: string, revision: number, change: Edit) {
    return draft(await this.courses.edit(id, ownerId, revision, change));
  }

  async prepare(id: string, lessonId: string, ownerId: string, contentType: LessonMedia) {
    this.findLesson(await this.load(id, ownerId), lessonId);
    return this.storage.prepare(id, lessonId, contentType);
  }

  async saveLesson(id: string, lessonId: string, ownerId: string, data: LessonInput) {
    const course = await this.load(id, ownerId);
    assertRevision(course, data.revision);
    this.findLesson(course, lessonId);
    const media = lessonMediaType(data.kind);
    const attachment = data.upload && media
      ? { key: await this.storage.finalize(id, lessonId, data.upload.id, media), name: data.upload.name }
      : undefined;
    try {
      return await this.edit(id, ownerId, data.revision, { kind: "lesson", id: lessonId, data, attachment });
    } catch (error) {
      if (attachment && error instanceof CatalogError) {
        await this.storage.remove(attachment.key).catch(() => this.logger.warn("Não foi possível remover um material sem aula."));
      }
      throw error;
    }
  }

  async reviewDetail(id: string): Promise<CourseReviewDto> {
    const course = await this.load(id);
    if (course.status !== "REVIEW" || !course.submittedAt) throw courseNotFound();
    const dto = draft(course);
    const modules = await Promise.all(course.modules.map(async (module) => ({
      id: module.id, title: module.title, lessons: await Promise.all(module.lessons.map((lesson) => this.withAsset(lesson))),
    })));
    return { ...dto, modules, instructor: course.owner.name, submittedAt: course.submittedAt.toISOString(), ready: canPublish(course) };
  }

  async decide(id: string, reviewerId: string, decision: Decision) {
    return draft(await this.courses.review(id, reviewerId, decision));
  }

  async unpublish(id: string, reviewerId: string) {
    await this.courses.unpublish(id, reviewerId);
    return { unpublished: true };
  }

  async published(query: Parameters<CourseRepository["listPublished"]>[0], page: number, pageSize: number) {
    const { items, total } = await this.courses.listPublished(query, page, pageSize);
    return { items: items.map(publicCourse), meta: { total, page, pageSize } };
  }

  async bySlug(slug: string) {
    const course = await this.courses.findPublished(slug);
    if (!course) throw courseNotFound();
    return publicCourse(course);
  }

  private async load(id: string, ownerId?: string) {
    const course = await this.courses.find(id, ownerId);
    if (!course) throw courseNotFound();
    return course;
  }

  private findLesson(course: CourseRecord, lessonId: string) {
    const lesson = course.modules.flatMap((module) => module.lessons).find(({ id }) => id === lessonId);
    if (!lesson) throw courseNotFound();
    return lesson;
  }

  private async withAsset(lesson: LessonRecord) {
    return { ...lessonDto(lesson), assetUrl: lesson.assetKey ? await this.storage.read(lesson.assetKey) : undefined };
  }
}
