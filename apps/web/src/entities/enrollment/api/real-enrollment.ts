import type { EnrolledCourseDto, EnrolledLessonDto, EnrollmentDto } from "@eduflow/contracts";
import { ApiRequestError } from "@/shared/api";
import { authenticatedHttp } from "@/shared/server-api";

async function find<T>(path: string) {
  try {
    return await authenticatedHttp<T>(path);
  } catch (failure) {
    if (failure instanceof ApiRequestError && [400, 404].includes(failure.status)) return null;
    throw failure;
  }
}

export const getEnrollments = () => authenticatedHttp<EnrollmentDto[]>("/me/enrollments");
export const getEnrolledCourse = (slug: string) => find<EnrolledCourseDto>(`/me/enrollments/${encodeURIComponent(slug)}`);
export const getEnrolledLesson = (slug: string, lessonId: string) => find<EnrolledLessonDto>(
  `/me/enrollments/${encodeURIComponent(slug)}/lessons/${encodeURIComponent(lessonId)}`,
);
