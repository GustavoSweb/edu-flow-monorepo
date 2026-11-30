import { fromApi } from "@/shared/api";
import { MOCK_COUPONS, MOCK_DRAFT, MOCK_INSTRUCTOR_COURSES, MOCK_PLATFORM_COURSES, MOCK_REVIEW, type CourseDraft, type CourseReview } from "./authoring-mock";

export const getInstructorCourses = () => fromApi("/instructor/courses", () => MOCK_INSTRUCTOR_COURSES);
export const getInstructorCoupons = () => fromApi("/instructor/coupons", () => MOCK_COUPONS);
export const getPlatformCourses = () => fromApi("/admin/courses", () => MOCK_PLATFORM_COURSES);

/** Rascunho do assistente de curso (T22–T25); `novo` devolve o exemplo do protótipo. */
export const getCourseDraft = (id: string) => fromApi<CourseDraft>(`/instructor/courses/${id}/draft`, () => ({ ...MOCK_DRAFT, id }));
export const getCourseReview = (id: string) => fromApi<CourseReview>(`/admin/courses/${id}/review`, () => ({ ...MOCK_REVIEW, id }));

/** Percentual do cupom ativo, ou null se inválido/expirado. */
export const getCouponPercent = (code: string) =>
  fromApi<number | null>(`/coupons/${encodeURIComponent(code)}`, () => {
    const c = MOCK_COUPONS.find((x) => x.code === code.toUpperCase() && x.active);
    return c ? Number.parseInt(c.discount, 10) : null;
  });
