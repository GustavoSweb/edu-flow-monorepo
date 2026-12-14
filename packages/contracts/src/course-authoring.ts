import { z } from "zod";
import { PracticeExerciseSchema } from "./practice";
import { COURSE_AREAS, EXAM_BOARDS } from "./catalog";

const title = z.string().trim().min(1).max(150);
const revision = z.number().int().positive();
export const CourseInfoSchema = z.object({
  title: title.min(5),
  subtitle: z.string().trim().max(240),
  description: z.string().trim().min(30).max(8000),
  audience: z.string().trim().min(5).max(500),
  area: z.enum(COURSE_AREAS),
  examBoard: z.enum(["", ...EXAM_BOARDS]),
  hours: z.number().int().min(1).max(4000),
});
export const CourseInfoUpdateSchema = CourseInfoSchema.extend({ revision });
export const CourseStructureSchema = z.object({
  revision,
  modules: z.array(z.object({
    id: z.uuid(), title,
    lessons: z.array(z.object({ id: z.uuid(), title })).max(200),
  })).max(100),
}).refine(({ modules }) => {
  const moduleIds = modules.map(({ id }) => id);
  const lessonIds = modules.flatMap(({ lessons }) => lessons.map(({ id }) => id));
  return new Set(moduleIds).size === moduleIds.length && new Set(lessonIds).size === lessonIds.length
    && lessonIds.length <= 500;
}, "Evite IDs repetidos e mantenha até 500 aulas por curso.");

export const CoursePriceSchema = z.object({
  revision,
  priceCents: z.number().int().min(0).max(10_000_000),
  monthlyPriceCents: z.number().int().min(50).max(10_000_000).nullable().optional(),
  installments: z.number().int().refine((value) => [1, 3, 6, 12].includes(value)),
}).refine(({ priceCents, installments, monthlyPriceCents }) =>
  priceCents !== 0 || (installments === 1 && !monthlyPriceCents), "Cursos gratuitos não têm parcelamento ou assinatura.");
export const CourseRevisionSchema = z.object({ revision });

export const LESSON_MEDIA_LIMIT = { "video/mp4": 2 * 1024 ** 3, "application/pdf": 50 * 1024 ** 2 } as const;
export const LessonMediaSchema = z.object({ contentType: z.enum(["video/mp4", "application/pdf"]) });
export const LessonKindSchema = z.enum(["TEXT", "LINK", "VIDEO", "PDF", "CODE"]);
export const SaveLessonSchema = z.object({
  revision,
  title,
  kind: LessonKindSchema,
  description: z.string().trim().max(8000),
  content: z.string().trim().max(30_000),
  practice: PracticeExerciseSchema.optional(),
  freePreview: z.boolean(),
  allowDownload: z.boolean(),
  upload: z.object({ id: z.uuid(), name: z.string().trim().min(1).max(255).refine((name) => !/[\\/]/.test(name)) }).optional(),
}).refine(({ kind, content, upload, practice }) => {
  if (kind === "CODE") return !upload && content === "" && Boolean(practice);
  if (practice) return false;
  if (kind === "TEXT") return !upload && content.length > 0;
  if (kind === "LINK") return !upload && z.url({ protocol: /^https?$/ }).safeParse(content).success;
  return content === "";
}, "Informe um conteúdo válido para o tipo de aula.");

export const COURSE_REVIEW_CRITERIA = [
  "Título e descrição fiéis ao conteúdo", "Capa e preço definidos", "Aulas e materiais conferidos",
  "Questões com fonte pública, quando aplicável", "Sem material de terceiros sem autorização",
] as const;
export const CourseDecisionSchema = z.discriminatedUnion("decision", [
  z.object({
    revision, decision: z.literal("approve"), comment: z.string().trim().max(2000),
    criteria: z.array(z.literal(true)).length(COURSE_REVIEW_CRITERIA.length),
  }),
  z.object({ revision, decision: z.literal("changes"), comment: z.string().trim().min(10).max(2000) }),
]);

export type CourseStatus = "PUBLISHED" | "REVIEW" | "DRAFT" | "UNPUBLISHED";
export type LessonKind = z.infer<typeof LessonKindSchema>;
export type LessonDraftDto = Omit<z.infer<typeof SaveLessonSchema>, "revision" | "upload"> & {
  id: string; assetName?: string; assetUrl?: string;
};
export type CourseDraftDto = z.infer<typeof CourseInfoSchema> & {
  id: string; revision: number; status: CourseStatus; priceCents: number | null; installments: number;
  monthlyPriceCents?: number | null;
  reviewComment: string | null;
  modules: { id: string; title: string; lessons: LessonDraftDto[] }[];
};
export type CourseCardDto = {
  id: string; slug: string; title: string; status: CourseStatus; instructor: string;
  area: string; examBoard: string; modulesCount: number; lessonsCount: number; reviewComment: string | null;
};
export type CourseReviewDto = CourseDraftDto & { instructor: string; submittedAt: string; ready: boolean };
