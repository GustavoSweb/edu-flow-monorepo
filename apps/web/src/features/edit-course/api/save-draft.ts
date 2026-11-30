import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";

/** Salva uma parte do rascunho do curso (dados, estrutura, preço…). */
export async function saveDraft(courseId: string, part: string, body: unknown) {
  if (env.useMocks) return delay(400);
  await http(`/instructor/courses/${courseId}/${part}`, { method: "PUT", body: JSON.stringify(body) });
}
