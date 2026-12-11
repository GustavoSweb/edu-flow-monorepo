import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import type { CourseDraftDto } from "@eduflow/contracts";

/** Salva uma parte do rascunho do curso (dados, estrutura, preço…). */
export async function saveDraft(courseId: string, part: string, body: unknown): Promise<CourseDraftDto | undefined> {
  if (env.useMocks) {
    await delay(400);
    return;
  }
  return http<CourseDraftDto>(`/instructor/courses/${courseId}/${part}`, { method: "PUT", body: JSON.stringify(body) });
}

export const createCourse = (body: unknown) => http<CourseDraftDto>("/instructor/courses", { method: "POST", body: JSON.stringify(body) });
