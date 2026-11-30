import type { Metadata } from "next";
import { getStudentPerformance } from "@/entities/metric";
import { BarList, ButtonLink, Card, Container, DataTable, PageHeader, StatCard, Td, Th } from "@/shared/ui";

export const metadata: Metadata = { title: "Meu desempenho · EduFlow" };

/** T18: desempenho do aluno por disciplina e por banca. */
export async function PerformancePage() {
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
