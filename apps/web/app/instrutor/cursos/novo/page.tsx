import { redirect } from "next/navigation";

/** Cria o rascunho e abre o assistente (nos dados de exemplo, o rascunho do protótipo). */
export default function NewCoursePage() {
  redirect("/instrutor/cursos/c-2/dados");
}
