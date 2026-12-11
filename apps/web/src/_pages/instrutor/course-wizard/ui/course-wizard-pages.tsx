import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCourseDraft, getDraftLesson } from "@/entities/course-authoring";
import { CatalogLessonForm, CourseInfoForm, LessonEditor, PricingForm, StructureEditor } from "@/features/edit-course";
import { env } from "@/shared/config";
import { Container } from "@/shared/ui";
import { CourseWizardHeader } from "@/widgets/course-wizard-header";

export const metadata: Metadata = { title: "Editar curso · EduFlow" };

type Props = { params: Promise<{ id: string }> };
const base = (id: string) => `/instrutor/cursos/${id}`;

/** T22: dados do curso. */
export async function CourseInfoPage({ params }: Props) {
  const draft = await getCourseDraft((await params).id);
  return (
    <Container className="flex flex-col gap-6 py-10">
      <CourseWizardHeader courseId={draft.id} title={draft.title} step={0} formId="dados-do-curso" />
      <CourseInfoForm draft={draft} formId="dados-do-curso" nextHref={`${base(draft.id)}/estrutura`} />
    </Container>
  );
}

/** T23: estrutura (módulos e aulas). */
export async function CourseStructurePage({ params }: Props) {
  const draft = await getCourseDraft((await params).id);
  return (
    <Container className="flex flex-col gap-6 py-10">
      <CourseWizardHeader courseId={draft.id} title={draft.title} step={1} nextHref={`${base(draft.id)}/preco`} formId={env.useMocks ? undefined : "estrutura-do-curso"} />
      <StructureEditor courseId={draft.id} initial={draft.modules} initialRevision={draft.revision} formId="estrutura-do-curso" nextHref={`${base(draft.id)}/preco`} priceDefined={draft.priceCents !== null} />
    </Container>
  );
}

/** T24: editor de aula. */
export async function LessonEditorPage({ params }: { params: Promise<{ id: string; lessonId: string }> }) {
  const { id, lessonId } = await params;
  const draft = await getCourseDraft(id);
  const mIndex = draft.modules.findIndex((m) => m.lessons.some((l) => l.id === lessonId));
  const lesson = draft.modules[mIndex]?.lessons.find((l) => l.id === lessonId);
  if (!lesson) notFound();
  const moduleLabel = `Módulo ${mIndex + 1} · ${draft.modules[mIndex]?.title}`;
  const realLesson = env.useMocks ? null : await getDraftLesson(id, lessonId);
  return (
    <Container className="flex flex-col gap-6 py-10">
      <CourseWizardHeader courseId={draft.id} title={draft.title} step={1} nextHref={`${base(draft.id)}/estrutura`} />
      {realLesson && draft.revision !== undefined
        ? <CatalogLessonForm courseId={draft.id} revision={draft.revision} moduleLabel={moduleLabel} lesson={realLesson} />
        : <LessonEditor courseId={draft.id} moduleLabel={moduleLabel} initialTitle={lesson.title} />}
    </Container>
  );
}

/** T25: preço e cupons. */
export async function CoursePricingPage({ params }: Props) {
  const draft = await getCourseDraft((await params).id);
  return (
    <Container className="flex flex-col gap-6 py-10">
      <CourseWizardHeader courseId={draft.id} title={draft.title} step={2} />
      <PricingForm draft={draft} />
    </Container>
  );
}
