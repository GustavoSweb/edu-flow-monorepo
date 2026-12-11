import type { Metadata } from "next";
import Link from "next/link";
import { getCourseMetrics, getInstructorHome, getInstructorResults, metricCards, metricFilters } from "@/entities/metric";
import { getPayouts } from "@/entities/settlement";
import { PayoutList } from "@/widgets/payout-list";
import { CourseMetricsPanel, RecentCourseSales } from "@/widgets/course-metrics";
import { COURSE_STATUS, getInstructorCoupons, getInstructorCourses } from "@/entities/course-authoring";
import { env } from "@/shared/config";
import { requireSession } from "@/entities/session";
import { CouponManager } from "@/features/edit-course";
import { cn, formatMoney } from "@/shared/lib";
import {
  Alert,
  ButtonLink,
  Card,
  ChipLink,
  Container,
  DataTable,
  IconBook,
  IconChart,
  IconPlus,
  IconTile,
  LineChart,
  PageHeader,
  StackedBars,
  StatCard,
  StatusPill,
  Tabs,
  Td,
  Th,
} from "@/shared/ui";

export const metadata: Metadata = { title: "Painel do instrutor · EduFlow" };

const SALE_STATUS = { PAID: { label: "Pix", tone: "success" }, PENDING: { label: "Pendente", tone: "warning" } } as const;

/** T20: painel do instrutor. */
export async function InstructorHomePage() {
  const [user, real, mock] = await Promise.all([
    requireSession(),
    env.useMocks ? null : getCourseMetrics("instructor", { period: "30d" }),
    env.useMocks ? getInstructorHome() : null,
  ]);
  const cards = real ? metricCards(real.totals) : mock?.kpis ?? [];
  return (
    <Container className="flex flex-col gap-8 py-10">
      <PageHeader eyebrow="Painel do instrutor" title={`Olá, ${user.firstName}.`} subtitle="Resumo dos seus cursos nos últimos 30 dias." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((k) => (
          <StatCard key={k.label} {...k} />
        ))}
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {[
          { icon: IconBook, title: "Gerenciar cursos", text: "Crie cursos, organize módulos e aulas, envie vídeos e PDFs.", href: "/instrutor/cursos", cta: "Ir para meus cursos" },
          { icon: IconChart, title: "Ver resultados", text: "Vendas, receita e conclusão de cada curso, com gráficos por mês.", href: "/instrutor/resultados", cta: "Abrir resultados" },
        ].map((c) => (
          <Card key={c.title} className="flex flex-col items-start gap-3 p-7">
            <IconTile>
              <c.icon />
            </IconTile>
            <h2 className="font-display text-2xl font-bold">{c.title}</h2>
            <p className="text-muted">{c.text}</p>
            <ButtonLink href={c.href} variant="secondary">
              {c.cta}
            </ButtonLink>
          </Card>
        ))}
      </div>
      {real && <RecentCourseSales sales={real.recentSales} />}
      {mock && <section aria-labelledby="vendas" className="flex flex-col gap-4">
        <h2 id="vendas" className="font-display text-2xl font-bold">
          Vendas recentes
        </h2>
        <DataTable>
          <thead>
            <tr>
              <Th>Aluno</Th>
              <Th>Curso</Th>
              <Th align="right">Valor</Th>
              <Th>Pagamento</Th>
              <Th>Quando</Th>
            </tr>
          </thead>
          <tbody>
            {mock.recentSales.map((s) => (
              <tr key={s.student}>
                <Td className="font-semibold">{s.student}</Td>
                <Td>{s.course}</Td>
                <Td align="right" className="font-mono text-sm whitespace-nowrap">
                  {formatMoney(s.amountCents)}
                </Td>
                <Td>
                  <StatusPill tone={s.status === "PAID" ? "success" : "warning"}>{s.status === "PAID" ? s.method : SALE_STATUS.PENDING.label}</StatusPill>
                </Td>
                <Td>{s.when}</Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </section>}
    </Container>
  );
}

const TABS = [
  { href: "/instrutor/cursos", label: "Todos" },
  { href: "/instrutor/cursos?status=publicados", label: "Publicados" },
  { href: "/instrutor/cursos?status=rascunhos", label: "Rascunhos" },
];

/** T21: meus cursos (instrutor). */
export async function InstructorCoursesPage({ searchParams }: { searchParams: Promise<{ status?: string; enviado?: string }> }) {
  const { status, enviado } = await searchParams;
  const courses = await getInstructorCourses();
  const shown = courses.filter((c) => (status === "publicados" ? c.status === "PUBLISHED" : status === "rascunhos" ? c.status !== "PUBLISHED" : true));
  const published = courses.filter((c) => c.status === "PUBLISHED").length;
  const active = status ? `/instrutor/cursos?status=${status}` : "/instrutor/cursos";

  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader
        eyebrow="Cursos"
        title="Meus cursos"
        subtitle={`${published} publicados · ${courses.filter((course) => course.status === "REVIEW").length} em revisão`}
        actions={
          <ButtonLink href="/instrutor/cursos/novo">
            <IconPlus size={18} /> Novo curso
          </ButtonLink>
        }
      />
      {enviado && (
        <Alert tone="success" title="Curso enviado para revisão.">
          Acompanhe a decisão e os pedidos de ajuste na lista de cursos.
        </Alert>
      )}
      <Tabs items={TABS} active={active} />
      <DataTable>
        <thead>
          <tr>
            <Th>Curso</Th>
            <Th>Status</Th>
            <Th align="right">Alunos</Th>
            <Th align="right">Receita</Th>
            <Th>Conclusão</Th>
            <Th>
              <span className="sr-only">Ações</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {shown.map((c) => (
            <tr key={c.id}>
              <Td>
                <p className="font-semibold">{c.title}</p>
                <p className="text-xs text-muted">{c.meta}</p>
              </Td>
              <Td>
                <StatusPill tone={COURSE_STATUS[c.status].tone}>{COURSE_STATUS[c.status].label}</StatusPill>
              </Td>
              <Td align="right" className="font-mono text-sm">
                {c.students ?? "—"}
              </Td>
              <Td align="right" className="font-mono text-sm whitespace-nowrap">
                {c.revenueCents === undefined ? "—" : c.revenueCents === 0 ? "Grátis" : formatMoney(c.revenueCents).replace(/,00$/, "")}
              </Td>
              <Td>
                {c.completion === undefined ? (
                  "—"
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 w-20 overflow-hidden rounded-full bg-sunken">
                      <span className="block h-full bg-action" style={{ width: `${c.completion}%` }} />
                    </span>
                    <span className="font-mono text-xs text-muted">{c.completion}%</span>
                  </span>
                )}
              </Td>
              <Td className="whitespace-nowrap">
                {c.status === "PUBLISHED" ? (
                  <span className="flex gap-4">
                    <Link href={`/instrutor/cursos/${c.id}/dados`} className="font-semibold text-link no-underline hover:underline">
                      Editar
                    </Link>
                    <Link href={`/cursos/${c.slug}`} className="font-semibold text-link no-underline hover:underline">
                      Ver página
                    </Link>
                  </span>
                ) : (
                  <Link href={`/instrutor/cursos/${c.id}/dados`} className="font-semibold text-link no-underline hover:underline">
                    Continuar edição
                  </Link>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Container>
  );
}

const PERIODS = ["7 dias", "6 meses", "12 meses"];
const DOT = ["bg-chart-1", "bg-chart-2", "bg-chart-3"];

/** T27: resultados do instrutor com gráficos. */
export async function InstructorResultsPage({ searchParams }: { searchParams: Promise<{ periodo?: string; curso?: string }> }) {
  const { periodo, curso } = await searchParams;
  if (!env.useMocks) {
    const filters = metricFilters(periodo, curso);
    const [data, payouts] = await Promise.all([getCourseMetrics("instructor", filters), getPayouts()]);
    return <Container className="grid gap-6 py-10">
      <PageHeader title="Resultados" subtitle="Vendas e aprendizagem dos seus cursos." />
      <CourseMetricsPanel data={data} filters={filters} path="/instrutor/resultados" />
      <section className="grid gap-3">
        <h2 className="font-display text-2xl font-bold">Histórico de repasses</h2>
        <PayoutList payouts={payouts} />
      </section>
    </Container>;
  }
  const [data, courses] = await Promise.all([getInstructorResults(), getInstructorCourses()]);
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader
        eyebrow="Painel do instrutor"
        title="Resultados"
        subtitle="Vendas e aprendizagem dos seus cursos. Dados atualizados há 2 horas."
        actions={
          <div className="flex gap-2" role="group" aria-label="Período">
            {PERIODS.map((p) => (
              <ChipLink key={p} href={`?periodo=${encodeURIComponent(p)}`} active={p === (periodo ?? "6 meses")}>
                {p}
              </ChipLink>
            ))}
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data.kpis.map((k) => (
          <StatCard key={k.label} {...k} />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="flex flex-col gap-2 p-6">
          <h2 className="font-semibold">Receita por curso</h2>
          <p className="text-sm text-muted">Mensal, em R$ mil</p>
          <StackedBars labels={data.months} series={data.revenue} title="Receita mensal por curso, em milhares de reais" />
        </Card>
        <Card className="flex flex-col gap-2 p-6">
          <h2 className="font-semibold">Taxa de conclusão</h2>
          <p className="text-sm text-muted">% de alunos que terminaram</p>
          <LineChart labels={data.months} series={data.completion} title="Taxa de conclusão mensal por curso" />
        </Card>
      </div>
      <Card className="flex flex-col gap-3 p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Cursos</h2>
          <p className="text-xs text-muted">
            {courses.filter((c) => c.status === "PUBLISHED").length} publicados · {courses.filter((c) => c.status !== "PUBLISHED").length} em revisão
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-[15px]">
            <thead className="font-mono text-[11px] tracking-[0.1em] text-muted uppercase">
              <tr>
                <th className="border-b border-border py-3 font-semibold">Curso</th>
                <th className="border-b border-border py-3 font-semibold">Status</th>
                <th className="border-b border-border py-3 text-right font-semibold">Alunos</th>
                <th className="border-b border-border py-3 text-right font-semibold">Receita</th>
                <th className="border-b border-border py-3 pl-6 font-semibold">Conclusão</th>
              </tr>
            </thead>
            <tbody>
              {courses.map((c, i) => (
                <tr key={c.id} className="[&>td]:border-b [&>td]:border-border [&>td]:py-3 last:[&>td]:border-0">
                  <td>
                    <span className="flex items-center gap-3">
                      <span aria-hidden="true" className={cn("size-2.5 rounded-[2px]", DOT[i] ?? "bg-border-strong")} />
                      {c.title}
                    </span>
                  </td>
                  <td>
                    <StatusPill tone={COURSE_STATUS[c.status].tone}>{COURSE_STATUS[c.status].label}</StatusPill>
                  </td>
                  <td className="text-right font-mono text-sm">{c.students ?? "—"}</td>
                  <td className="text-right font-mono text-sm">{c.revenueCents ? formatMoney(c.revenueCents).replace(/,00$/, "") : "—"}</td>
                  <td className="pl-6">
                    {c.completion !== undefined ? (
                      <span className="block h-1.5 w-24 overflow-hidden rounded-full bg-sunken">
                        <span className="block h-full bg-action" style={{ width: `${c.completion}%` }} />
                      </span>
                    ) : (
                      <span className="text-xs text-muted">Aguardando revisão</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </Container>
  );
}

/** Cupons de todos os cursos do instrutor. */
export async function InstructorCouponsPage() {
  if (!env.useMocks) {
    const courses = await getInstructorCourses();
    return (
      <Container className="flex flex-col gap-6 py-10">
        <PageHeader title="Cupons" subtitle="Escolha o curso em que o desconto será aplicado." />
        {courses.length === 0 && <p>Crie um curso para cadastrar cupons.</p>}
        {courses.map((course) => (
          <Card key={course.id} className="flex items-center justify-between gap-3 p-5">
            <p className="font-semibold">{course.title}</p>
            <ButtonLink href={`/instrutor/cursos/${course.id}/preco`} size="sm">Gerenciar cupons</ButtonLink>
          </Card>
        ))}
      </Container>
    );
  }
  const coupons = await getInstructorCoupons();
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Vendas" title="Cupons" subtitle="Descontos válidos para todos os seus cursos publicados." />
      <Card className="p-6 sm:p-7">
        <CouponManager initial={coupons} />
      </Card>
    </Container>
  );
}
