import { SaveDraftButton } from "@/features/edit-course";
import { Button, ButtonLink, IconArrowLeft, PageHeader, Stepper } from "@/shared/ui";
import { env } from "@/shared/config";

const STEPS = ["Dados do curso", "Estrutura", "Preço e cupons", "Revisão"];

/** Cabeçalho do assistente de curso (T22–T25): título, salvar rascunho, continuar e etapas. */
export function CourseWizardHeader({
  courseId,
  title,
  step,
  nextHref,
  editingLesson = false,
  formId,
}: {
  courseId: string;
  title: string;
  step: number;
  nextHref?: string;
  editingLesson?: boolean;
  /** Quando há formulário na etapa, "Continuar" o envia (e ele valida antes de seguir). */
  formId?: string;
}) {
  const course = `/instrutor/cursos/${courseId}`;
  const back = editingLesson || step === 2
    ? { href: `${course}/estrutura`, label: "Voltar à estrutura" }
    : step === 1
      ? { href: `${course}/dados`, label: "Voltar aos dados do curso" }
      : { href: "/instrutor/cursos", label: "Voltar a Meus cursos" };

  return (
    <>
      <nav aria-label="Voltar no editor do curso" className="sticky top-16 z-10 -my-2 border-b border-border bg-bg py-2">
        <ButtonLink href={back.href} size="sm" variant="secondary">
          <IconArrowLeft size={16} /> {back.label}
        </ButtonLink>
      </nav>
      <PageHeader
        eyebrow={editingLesson ? "Editar aula" : courseId === "novo" ? "Novo curso" : "Editar curso"}
        title={title || "Novo curso"}
        actions={
          <>
            {env.useMocks && <SaveDraftButton courseId={courseId} />}
            {formId ? (
              <Button type="submit" form={formId}>
                Continuar
              </Button>
            ) : (
              nextHref && <ButtonLink href={nextHref}>Continuar</ButtonLink>
            )}
          </>
        }
      />
      <Stepper steps={env.useMocks ? STEPS : ["Dados do curso", "Estrutura", "Preço", "Revisão"]} current={step} />
    </>
  );
}
