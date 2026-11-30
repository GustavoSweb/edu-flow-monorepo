import type { Metadata } from "next";
import { getQuestions } from "@/entities/question";
import { QuestionBank } from "@/features/question-filters";
import { ButtonLink, Container, IconPlay, PageHeader } from "@/shared/ui";

export const metadata: Metadata = { title: "Questões por banca · EduFlow" };

/** T16: banco de questões do aluno. */
export async function QuestionBankPage() {
  const questions = await getQuestions();
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader
        eyebrow="Banco de questões"
        title="Questões por banca"
        subtitle="Monte um bloco com os filtros e responda com comentário em cada questão."
        actions={
          <ButtonLink href="/questoes/resolver">
            <IconPlay size={18} /> Responder 10 questões
          </ButtonLink>
        }
      />
      <QuestionBank questions={questions} total={418} />
    </Container>
  );
}
