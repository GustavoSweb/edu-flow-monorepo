import type { Metadata } from "next";
import { getPerformance } from "@/entities/assessment";
import { getStudentPerformance } from "@/entities/metric";
import { env } from "@/shared/config";
import { BarList, ButtonLink, Card, Container, DataTable, PageHeader, StatCard, Td, Th } from "@/shared/ui";

export const metadata: Metadata = { title: "Meu desempenho · EduFlow" };

/** T18: desempenho do aluno por disciplina e por banca. */
export async function PerformancePage() {
  if (!env.useMocks) {
    const performance = await getPerformance();
    const groups = [
      { label: "Por disciplina", rows: performance.byDiscipline },
      { label: "Por banca", rows: performance.byBoard },
    ];
    return (
      <Container className="flex flex-col gap-6 py-10">
        <PageHeader title="Meu desempenho" subtitle="Últimos 30 dias"
          actions={<ButtonLink href="/questoes" variant="secondary">Banco de questões</ButtonLink>} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Questões respondidas" value={String(performance.answered)} />
          <StatCard label="Acertos" value={String(performance.correct)} />
          <StatCard label="Taxa de acerto" value={`${performance.rate}%`} />
          <StatCard label="Simulados concluídos" value={String(performance.completedMocks)} />
        </div>
        {performance.review && <Card className="grid gap-2 p-5">
          <h2 className="font-semibold">Prioridade de revisão</h2>
          <p>{performance.review.label} · {performance.review.errors} {performance.review.errors === 1 ? "erro" : "erros"}</p>
          <div><ButtonLink href={`/questoes?q=${encodeURIComponent(performance.review.label)}`} variant="secondary">Revisar questões</ButtonLink></div>
        </Card>}
        {groups.map(({ label, rows }) => (
          <Card key={label} className="grid gap-3 p-5">
            <h2 className="font-semibold">{label}</h2>
            {rows.length === 0 ? <p>Nenhuma resposta corrigida no período.</p>
              : <ul className="grid gap-2">{rows.map((row) => (
                <li key={row.label} className="flex flex-wrap justify-between gap-2 border-t border-border pt-2">
                  <span>{row.label}</span><span>{row.correct} de {row.answered} acertos · {row.rate}%</span>
                </li>
              ))}</ul>}
          </Card>
        ))}
        <Card className="grid gap-3 p-5">
          <h2 className="font-semibold">Sessões recentes</h2>
          {performance.recent.length === 0 && <p>Inicie um treino ou simulado para acompanhar sua evolução.</p>}
          <ul className="grid gap-3">{performance.recent.map((attempt) => (
            <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{attempt.mode === "MOCK" ? "Simulado" : "Treino"} · {attempt.answered}/{attempt.total} respondidas
                {attempt.score === null ? "" : ` · ${attempt.score}% de acerto`}</span>
              <ButtonLink variant="secondary" href={`/questoes/resolver?sessao=${attempt.id}`}>{attempt.finishedAt ? "Rever correção" : "Continuar"}</ButtonLink>
            </li>
          ))}</ul>
        </Card>
      </Container>
    );
  }
  const data = await getStudentPerformance();
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Desempenho" title="Meu desempenho" subtitle="Últimos 30 dias · todas as bancas" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data.kpis.map((k) => (
          <StatCard key={k.label} {...k} />
        ))}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_380px]">
        <Card className="flex flex-col gap-5 p-6">
          <h2 className="font-display text-xl font-bold">Acertos por disciplina</h2>
          <BarList items={data.byDiscipline} />
        </Card>
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-3 border-warning/70 p-6">
            <p className="flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.14em] uppercase">
              <span aria-hidden="true" className="size-3 rounded-full border-2 border-fg bg-accent" /> O que revisar primeiro
            </p>
            <h2 className="font-semibold">{data.weakest.title}</h2>
            <p className="text-sm text-muted">{data.weakest.text}</p>
            <ButtonLink href="/questoes" className="self-start">
              Revisar crase
            </ButtonLink>
          </Card>
          <DataTable className="px-4" aria-label="Acertos por banca">
            <thead>
              <tr>
                <Th>Banca</Th>
                <Th align="right">Questões</Th>
                <Th align="right">Acertos</Th>
              </tr>
            </thead>
            <tbody>
              {data.byBoard.map((b) => (
                <tr key={b.board}>
                  <Td>{b.board}</Td>
                  <Td align="right" className="font-mono text-sm">
                    {b.questions}
                  </Td>
                  <Td align="right" className="font-mono text-sm">
                    {b.rate}%
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </div>
    </Container>
  );
}
