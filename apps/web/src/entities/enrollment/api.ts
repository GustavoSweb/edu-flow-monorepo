import { fromApi } from "@/shared/api";
import { MOCK_LESSONS, MOCK_MY_COURSES, MOCK_PLAYERS, MOCK_STUDENT_HOME, type CoursePlayer, type LessonDetails } from "./model";

export const getStudentHome = () => fromApi("/me/home", () => MOCK_STUDENT_HOME);
export const getMyCourses = () => fromApi("/me/enrollments", () => MOCK_MY_COURSES);

/** Cursos sem grade de exemplo própria reaproveitam a do curso do TJ-SP, com o próprio título. */
function mockPlayer(slug: string): CoursePlayer | null {
  const own = MOCK_PLAYERS[slug];
  if (own) return own;
  const mine = MOCK_MY_COURSES.find((c) => c.slug === slug);
  const base = Object.values(MOCK_PLAYERS)[0];
  if (!mine || !base) return null;
  return { ...base, slug, title: mine.title, examBoard: mine.examBoard, progress: mine.progress };
}

export const getCoursePlayer = (slug: string) => fromApi<CoursePlayer | null>(`/me/enrollments/${slug}`, () => mockPlayer(slug));

export const getLesson = (slug: string, lessonId: string) =>
  fromApi<LessonDetails | null>(`/me/enrollments/${slug}/lessons/${lessonId}`, () => {
    const player = mockPlayer(slug);
    if (!player) return null;
    const own = MOCK_LESSONS[lessonId];
    if (own && own.courseSlug === player.slug) return own;
    const all = player.modules.flatMap((m) => m.lessons);
    const idx = all.findIndex((l) => l.id === lessonId);
    const item = all[idx];
    const base = item?.kind === "code" ? MOCK_LESSONS["ed-3-3"] : MOCK_LESSONS["l-3-5"];
    if (!item || !base) return null;
    const prev = all[idx - 1];
    const next = all[idx + 1];
    return {
      ...base,
      id: item.id,
      courseSlug: slug,
      courseTitle: player.title,
      progress: player.progress,
      kind: item.kind,
      title: item.title,
      length: item.length,
      prev: prev && { id: prev.id, title: prev.title },
      next: next && { id: next.id, title: next.title },
    };
  });
