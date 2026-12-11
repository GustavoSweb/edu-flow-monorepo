import type { Metadata } from "next";
import { QuestionFiltersSchema } from "@eduflow/contracts";
import { loadQuestionBank, questionQuery } from "@/entities/assessment";
import { getQuestions } from "@/entities/question";
import { QuestionBank } from "@/features/question-filters";
import { StartAssessmentForm } from "@/features/take-assessment";
import { env } from "@/shared/config";
import { Alert, Button, ButtonLink, Card, Container, IconPlay, PageHeader, SelectField, TextField } from "@/shared/ui";

export const metadata: Metadata = { title: "Questões por banca · EduFlow" };

/** T16: banco de questões do aluno. */
export async function QuestionBankPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!env.useMocks) {
    const query = await searchParams;
    const parsed = QuestionFiltersSchema.safeParse({ ...query, year: query.year || undefined });
    const filters = parsed.success ? parsed.data : {};
    const page = Math.min(100_000, Math.max(1, Number.parseInt(String(query.page ?? ""), 10) || 1));
    const bank = await loadQuestionBank(filters, page);
    const { boards, disciplines, topics, years } = bank.facets;
    const facets = [
      { name: "board", label: "Banca", values: boards, selected: filters.board },
      { name: "discipline", label: "Disciplina", values: disciplines, selected: filters.discipline },
      { name: "topic", label: "Assunto", values: topics, selected: filters.topic },
      { name: "year", label: "Ano", values: years, selected: filters.year },
    ];
    return (
      <Container className="flex flex-col gap-5 py-10">
        <PageHeader title="Banco de questões" subtitle="Pratique com provas oficiais ou monte um simulado cronometrado."
          actions={<ButtonLink href="/desempenho" variant="secondary">Meu desempenho</ButtonLink>} />
        {query.salva === "1" && <Alert tone="success" title="Questão cadastrada." />}
        <Card className="grid gap-4 p-5">
          <form action="/questoes" className="flex flex-wrap items-end gap-3">
            <TextField label="Buscar questões" name="q" maxLength={120} defaultValue={filters.q} />
            {facets.map(({ name, label, selected, values }) => (
              <SelectField key={name} label={label} name={name} defaultValue={selected ?? ""}>
                <option value="">Todos</option>
                {values.map((value) => <option key={value}>{value}</option>)}
              </SelectField>
            ))}
            <Button type="submit">Filtrar</Button>
            <ButtonLink href="/questoes" variant="secondary">Limpar</ButtonLink>
          </form>
        </Card>
        {bank.total > 0
          ? <Card className="grid gap-3 p-5"><p>{bank.total} {bank.total === 1 ? "questão encontrada" : "questões encontradas"}</p>
              <StartAssessmentForm filters={filters} total={bank.total} /></Card>
          : <p>Nenhuma questão encontrada.</p>}
        {bank.items.map((question) => (
          <Card key={question.id} className="grid gap-2 p-5">
            <p className="text-sm">{[question.board, question.organ, question.role, question.discipline, question.topic, question.year].filter(Boolean).join(" · ")}</p>
            <h2 className="whitespace-pre-wrap font-semibold">{question.statement}</h2>
            {question.lastResult && <p className="text-sm">{question.lastResult === "RIGHT" ? "Última resposta correta" : "Última resposta incorreta"}</p>}
            <StartAssessmentForm filters={filters} total={1} questionId={question.id} />
          </Card>
        ))}
        <nav aria-label="Páginas do banco de questões" className="flex gap-3">
          {page > 1 && <ButtonLink variant="secondary" href={`/questoes?${questionQuery(filters, page - 1)}`}>Página anterior</ButtonLink>}
          {page * 20 < bank.total && <ButtonLink variant="secondary" href={`/questoes?${questionQuery(filters, page + 1)}`}>Próxima página</ButtonLink>}
        </nav>
      </Container>
    );
  }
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
