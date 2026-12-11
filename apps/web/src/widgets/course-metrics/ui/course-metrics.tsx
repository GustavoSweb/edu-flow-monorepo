import type { CourseMetricsDto, MetricsQuery, MetricTotals } from "@eduflow/contracts";
import { COURSE_STATUS } from "@/entities/course-authoring";
import { metricCards, metricNumber, metricRate } from "@/entities/metric";
import { formatMoney } from "@/shared/lib";
import { BarList, Button, Card, ChipLink, DataTable, SelectField, StackedBars, StatCard, StatusPill, Td, Th } from "@/shared/ui";

const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });
const day = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" });
const periods = [
  { value: "7d", label: "7 dias" }, { value: "30d", label: "30 dias" },
  { value: "6m", label: "6 meses" }, { value: "12m", label: "12 meses" },
] as const;

function totalsCells(row: MetricTotals) {
  return <>
    <Td align="right">{metricNumber(row.sales)}</Td>
    <Td align="right" className="whitespace-nowrap">{formatMoney(row.revenueCents)}</Td>
    <Td align="right">{metricNumber(row.enrollments)}</Td>
    <Td align="right">{metricNumber(row.started)}</Td>
    <Td align="right">{metricNumber(row.completed)}</Td>
    <Td align="right">{metricRate(row.averageProgress)}</Td>
    <Td align="right">{metricRate(row.completionRate)}</Td>
  </>;
}

export function RecentCourseSales({ sales }: { sales: CourseMetricsDto["recentSales"] }) {
  return <section className="grid gap-3" aria-labelledby="course-recent-sales">
    <h2 id="course-recent-sales" className="font-display text-2xl font-bold">Vendas recentes</h2>
    {sales.length === 0 ? <p>Nenhuma venda confirmada no período.</p> : <DataTable>
      <thead><tr><Th>Curso</Th><Th>Pagamento</Th><Th>Data</Th><Th align="right">Valor pago</Th></tr></thead>
      <tbody>{sales.map((sale) => <tr key={sale.id}>
        <Td>{sale.course}</Td><Td>{sale.method === "PIX" ? "Pix" : "Cartão"}</Td>
        <Td>{date.format(new Date(sale.date))}</Td><Td align="right">{formatMoney(sale.amountCents)}</Td>
      </tr>)}</tbody>
    </DataTable>}
  </section>;
}

export function CourseMetricsPanel({ data, filters, path, admin = false }: {
  data: CourseMetricsDto; filters: MetricsQuery; path: string; admin?: boolean;
}) {
  const labels = data.timeline.map(({ date }) => data.bucket === "day" ? day.format(new Date(date)) :
    `${month.format(new Date(date)).replace(".", "")}/${date.slice(2, 4)}`);
  const areas = data.byArea.filter(({ grossCents }) => grossCents > 0).sort((a, b) => b.grossCents - a.grossCents);
  const visible = areas.slice(0, areas.length > 5 ? 4 : 5);
  const revenue = admin ? visible.map(({ area }) => ({
    name: area, values: data.timeline.map((row) => (row.areas.find((value) => value.area === area)?.grossCents ?? 0) / 100_000),
  })) : [{ name: "Vendas dos cursos selecionados", values: data.timeline.map((row) => row.grossCents / 100_000) }];
  if (admin && areas.length > visible.length) revenue.push({
    name: "Outras áreas", values: data.timeline.map((row) => row.areas
      .filter(({ area }) => !visible.some((item) => item.area === area))
      .reduce((sum, item) => sum + item.grossCents / 100_000, 0)),
  });
  const completion = data.byArea.flatMap(({ area, completionRate }) =>
    completionRate === null ? [] : [{ label: area, value: completionRate }]);
  const courses = new Map(data.courses.map((course) => [course.id, course]));

  return <div className="grid min-w-0 gap-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <nav className="flex flex-wrap gap-2" aria-label="Período das métricas">
        {periods.map(({ value, label }) => <ChipLink key={value} active={value === filters.period}
          href={`${path}?${new URLSearchParams({ periodo: value, ...(filters.courseId && { curso: filters.courseId }) })}`}>
          {label}
        </ChipLink>)}
      </nav>
      <form action={path} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="periodo" value={filters.period} />
        <SelectField label="Curso" name="curso" defaultValue={filters.courseId ?? ""}>
          <option value="">Todos os cursos</option>
          {data.courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
        </SelectField>
        <Button type="submit" variant="secondary">Filtrar</Button>
      </form>
    </div>
    <p className="text-sm text-muted">
      De {day.format(new Date(data.startsAt))} a {date.format(new Date(data.asOf))}. Progresso e conclusão consideram as matrículas iniciadas no período, incluindo gratuitas e sem contar as revogadas.
    </p>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{metricCards(data.totals).map((metric) => <StatCard key={metric.label} {...metric} />)}</div>
    <Card className="grid gap-3 p-5">
      <h2 className="font-semibold">{admin ? "Receita bruta por área" : "Receita bruta ao longo do período"}</h2>
      <p className="text-sm text-muted">Valores pagos em R$ mil. A receita após estornos deduz os reembolsos confirmados no período.</p>
      {data.totals.grossCents ? <StackedBars labels={labels} series={revenue} title="Receita bruta em milhares de reais" />
        : <p>Nenhuma venda confirmada no período.</p>}
    </Card>
    {admin && <Card className="grid gap-3 p-5">
      <h2 className="font-semibold">Conclusão por área</h2>
      {completion.length ? <BarList items={completion} /> : <p>Nenhuma matrícula no período.</p>}
    </Card>}
    <section className="grid gap-3">
      <h2 className="font-display text-2xl font-bold">Desempenho por curso</h2>
      {data.byCourse.length === 0 ? <p>Nenhum curso disponível.</p> : <DataTable>
        <thead><tr><Th>Curso</Th><Th>Situação</Th><Th align="right">Vendas</Th><Th align="right">Receita após estornos</Th>
          <Th align="right">Matrículas</Th><Th align="right">Com atividade</Th><Th align="right">Concluídas</Th>
          <Th align="right">Progresso médio</Th><Th align="right">Conclusão</Th></tr></thead>
        <tbody>{data.byCourse.map((row) => {
          const course = courses.get(row.id);
          if (!course) return null;
          const status = COURSE_STATUS[course.status];
          return <tr key={row.id}><Td>{course.title}</Td><Td><StatusPill tone={status.tone}>{status.label}</StatusPill></Td>
            {totalsCells(row)}</tr>;
        })}</tbody>
      </DataTable>}
    </section>
    <details className="grid gap-3">
      <summary className="cursor-pointer font-semibold">Ver série por período</summary>
      <DataTable>
        <thead><tr><Th>{data.bucket === "day" ? "Dia" : "Mês"}</Th><Th align="right">Vendas</Th><Th align="right">Receita após estornos</Th>
          <Th align="right">Matrículas</Th><Th align="right">Com atividade</Th><Th align="right">Concluídas</Th>
          <Th align="right">Progresso médio</Th><Th align="right">Conclusão</Th></tr></thead>
        <tbody>{data.timeline.map((row, index) => <tr key={row.date}><Td>{labels[index]}</Td>{totalsCells(row)}</tr>)}</tbody>
      </DataTable>
    </details>
    <RecentCourseSales sales={data.recentSales} />
  </div>;
}
