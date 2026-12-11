import type {
  CatalogQuery, CourseDecisionSchema, CourseInfoSchema, CoursePriceSchema, CourseStatus, CourseStructureSchema,
  LessonDraftDto, LessonKind, LessonMediaSchema, SampleUpload, SaveLessonSchema,
} from "@eduflow/contracts";
import type { z } from "zod";
import { PracticeExerciseSchema } from "@eduflow/contracts";

export type CourseInfo = z.infer<typeof CourseInfoSchema>;
export type Structure = z.infer<typeof CourseStructureSchema>["modules"];
export type Price = Omit<z.infer<typeof CoursePriceSchema>, "revision">;
export type LessonInput = z.infer<typeof SaveLessonSchema>;
export type LessonMedia = z.infer<typeof LessonMediaSchema>["contentType"];
export type Decision = z.infer<typeof CourseDecisionSchema>;
export type Attachment = { key: string; name: string };
export type LessonRecord = Omit<LessonDraftDto, "assetName" | "assetUrl" | "practice"> & {
  practice: unknown;
  assetKey: string | null; assetName: string | null;
};
export type CourseRecord = Omit<CourseInfo, "area" | "examBoard"> & {
  id: string; ownerId: string; slug: string; revision: number; status: CourseStatus; owner: { name: string };
  area: string; examBoard: string; priceCents: number | null; installments: number; monthlyPriceCents: number | null;
  submittedAt: Date | null; reviewComment: string | null;
  modules: { id: string; title: string; lessons: LessonRecord[] }[];
};
export type PublishedCourse = Omit<CourseRecord, "modules"> & {
  modules: { title: string; lessons: Pick<LessonRecord, "kind">[] }[];
};
export type Edit =
  | { kind: "info"; data: CourseInfo }
  | { kind: "structure"; data: Structure }
  | { kind: "price"; data: Price }
  | { kind: "lesson"; id: string; data: LessonInput; attachment?: Attachment }
  | { kind: "submit" };

export class CatalogError extends Error {
  constructor(readonly code: "COURSE_NOT_FOUND" | "COURSE_CONFLICT" | "COURSE_INCOMPLETE" | "INVALID_COURSE_FILE", message: string) {
    super(message);
  }
}

export abstract class CourseRepository {
  abstract create(ownerId: string, info: CourseInfo): Promise<CourseRecord>;
  abstract list(ownerId?: string): Promise<CourseRecord[]>;
  abstract find(id: string, ownerId?: string): Promise<CourseRecord | null>;
  abstract listPublished(query: CatalogQuery, page: number, pageSize: number): Promise<{ items: PublishedCourse[]; total: number }>;
  abstract findPublished(slug: string): Promise<PublishedCourse | null>;
  abstract edit(id: string, ownerId: string, revision: number, change: Edit): Promise<CourseRecord>;
  abstract review(id: string, reviewerId: string, decision: Decision): Promise<CourseRecord>;
  abstract unpublish(id: string, reviewerId: string): Promise<void>;
}

export abstract class LessonStorage {
  abstract prepare(courseId: string, lessonId: string, type: LessonMedia): Promise<SampleUpload>;
  abstract finalize(courseId: string, lessonId: string, id: string, type: LessonMedia): Promise<string>;
  abstract read(key: string): Promise<string>;
  abstract remove(key: string): Promise<void>;
}

export function courseNotFound() {
  return new CatalogError("COURSE_NOT_FOUND", "Curso ou aula inexistente.");
}

export function assertRevision(course: CourseRecord, revision: number) {
  if (course.revision !== revision) {
    throw new CatalogError("COURSE_CONFLICT", "O curso mudou desde que você abriu esta página. Recarregue antes de continuar.");
  }
}

export function hasContent(lesson: Pick<LessonRecord, "assetKey" | "kind" | "content" | "practice">) {
  if (lesson.kind === "CODE") return PracticeExerciseSchema.safeParse(lesson.practice).success;
  return lesson.kind === "VIDEO" || lesson.kind === "PDF" ? Boolean(lesson.assetKey) : Boolean(lesson.content.trim());
}

export function canPublish(course: CourseRecord) {
  const lessons = course.modules.flatMap((module) => module.lessons);
  return course.priceCents !== null && lessons.length > 0 && lessons.every(hasContent);
}

export function assertPublishable(course: CourseRecord) {
  if (!canPublish(course)) {
    throw new CatalogError("COURSE_INCOMPLETE", "Defina o preço, adicione pelo menos uma aula e preencha o conteúdo de todas as aulas.");
  }
}

export function lessonMediaType(kind: LessonKind): LessonMedia | undefined {
  return kind === "VIDEO" ? "video/mp4" : kind === "PDF" ? "application/pdf" : undefined;
}
