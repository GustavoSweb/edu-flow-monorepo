import { redirect } from "next/navigation";
import { CourseInfoPage } from "@/_pages/instrutor/course-wizard";
import { env } from "@/shared/config";

/** Cria o rascunho e abre o assistente (nos dados de exemplo, o rascunho do protótipo). */
export default function NewCoursePage() {
  if (env.useMocks) redirect("/instrutor/cursos/c-2/dados");
  return <CourseInfoPage params={Promise.resolve({ id: "novo" })} />;
}
