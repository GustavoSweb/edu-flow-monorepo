import { SaveDraftButton } from "@/features/edit-course";
import { Button, ButtonLink, PageHeader, Stepper } from "@/shared/ui";

const STEPS = ["Dados do curso", "Estrutura", "Preço e cupons", "Revisão"];

/** Cabeçalho do assistente de curso (T22–T25): título, salvar rascunho, continuar e etapas. */
export function CourseWizardHeader({
  courseId,
  title,
  step,
  nextHref,
  formId,
}: {
  courseId: string;
  title: string;
  step: number;
  nextHref?: string;
  /** Quando há formulário na etapa, "Continuar" o envia (e ele valida antes de seguir). */
  formId?: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Novo curso"
        title={title}
        actions={
          <>
            <SaveDraftButton courseId={courseId} />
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
      <Stepper steps={STEPS} current={step} />
    </div>
  );
}
