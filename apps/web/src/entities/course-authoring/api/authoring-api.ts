import { COURSE_REVIEW_CRITERIA, type CouponDto, type CourseCardDto, type CourseDraftDto, type CourseReviewDto, type LessonDraftDto } from "@eduflow/contracts";
import { notFound } from "next/navigation";
import { ApiRequestError, fromApi } from "@/shared/api";
import { authenticatedHttp } from "@/shared/server-api";
import { env } from "@/shared/config";
import {
  MOCK_COUPONS, MOCK_DRAFT, MOCK_INSTRUCTOR_COURSES, MOCK_PLATFORM_COURSES, MOCK_REVIEW,
  type CourseDraft, type CourseReview, type DraftLesson, type InstructorCourse, type PlatformCourse,
} from "./authoring-mock";

const coursePath = (id: string) => `/instructor/courses/${encodeURIComponent(id)}`;
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const lessonKind: Record<LessonDraftDto["kind"], DraftLesson["kind"]> = { TEXT: "text", LINK: "link", PDF: "pdf", VIDEO: "video", CODE: "code" };

async function existing<T>(path: string) {
  try {
    return await authenticatedHttp<T>(path);
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status)) notFound();
    throw error;
  }
}

export async function getInstructorCourses(): Promise<InstructorCourse[]> {
  if (env.useMocks) return MOCK_INSTRUCTOR_COURSES;
  return (await authenticatedHttp<CourseCardDto[]>("/instructor/courses")).map((course) => ({
    ...course,
    meta: course.reviewComment && course.status === "DRAFT" ? course.reviewComment : `${course.modulesCount} módulos · ${course.lessonsCount} aulas`,
  }));
}

export async function getPlatformCourses(): Promise<PlatformCourse[]> {
  if (env.useMocks) return MOCK_PLATFORM_COURSES;
  return (await authenticatedHttp<CourseCardDto[]>("/admin/courses")).map((course) => ({
    ...course, meta: [course.examBoard, course.area].filter(Boolean).join(" · "), students: 0, regular: true,
  }));
}

export async function getCourseDraft(id: string): Promise<CourseDraft> {
  if (env.useMocks) return { ...MOCK_DRAFT, id };
  if (id === "novo") {
    return { id, title: "", subtitle: "", description: "", audience: "", area: "TI", examBoard: "", hours: "", priceCents: null, installments: 1, modules: [], coupons: [] };
  }
  if (!uuid.test(id)) notFound();
  const [draft, coupons] = await Promise.all([
    existing<CourseDraftDto>(`${coursePath(id)}/draft`),
    existing<CouponDto[]>(`${coursePath(id)}/coupons`),
  ]);
  return {
    ...draft, hours: String(draft.hours), coupons: coupons.map((coupon) => ({
      code: coupon.code, discount: `${coupon.percent}%`, uses: `${coupon.used}/${coupon.maxUses ?? "∞"}`,
      validUntil: coupon.expiresAt ? new Date(coupon.expiresAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "Sem prazo",
      active: coupon.active,
    })),
    modules: draft.modules.map((module) => ({
      ...module,
      lessons: module.lessons.map((lesson) => ({
        id: lesson.id, title: lesson.title, kind: lessonKind[lesson.kind],
        length: lesson.practice ? "Python" : lesson.assetName ?? (lesson.content ? lesson.kind === "LINK" ? "Link" : "Texto" : "Sem conteúdo"),
        configured: lesson.kind === "VIDEO" || lesson.kind === "PDF" ? Boolean(lesson.assetName)
          : lesson.kind === "CODE" ? Boolean(lesson.practice) : Boolean(lesson.content.trim()),
      })),
    })),
  };
}

export const getDraftLesson = (id: string, lessonId: string) => existing<LessonDraftDto>(`${coursePath(id)}/lessons/${encodeURIComponent(lessonId)}`);

export async function getCourseReview(id: string): Promise<CourseReview> {
  if (env.useMocks) return { ...MOCK_REVIEW, id };
  if (!uuid.test(id)) notFound();
  const dto = await existing<CourseReviewDto>(`/admin/courses/${id}/review`);
  return {
    id, title: dto.title, instructor: dto.instructor, revision: dto.revision, ready: dto.ready, draft: dto,
    sentAt: new Date(dto.submittedAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }),
    items: [], issue: { title: "", text: "" }, suggestedComment: "",
    checklist: COURSE_REVIEW_CRITERIA.map((label) => ({ label, ok: false })),
  };
}

export const getInstructorCoupons = () => fromApi("/instructor/coupons", () => MOCK_COUPONS);

export const getCouponPercent = (code: string) =>
  fromApi<number | null>(`/coupons/${encodeURIComponent(code)}`, () => {
    const c = MOCK_COUPONS.find((x) => x.code === code.toUpperCase() && x.active);
    return c ? Number.parseInt(c.discount, 10) : null;
  });
