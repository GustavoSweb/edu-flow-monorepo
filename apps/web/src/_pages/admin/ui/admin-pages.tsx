import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadQuestionBank } from "@/entities/assessment";
import { getRefundsForReview, refundLabels } from "@/entities/settlement";
import { ReviewRefund } from "./manage-settlement";
import { RealAdminOrderDetail, RealAdminOrders, RealAdminUsers } from "./admin-management-pages";
import { getAdminMetrics, getAdminOverview, getCourseMetrics, metricCards, metricFilters } from "@/entities/metric";
import { CourseMetricsPanel } from "@/widgets/course-metrics";
import { COURSE_STATUS, getCourseReview, getPlatformCourses } from "@/entities/course-authoring";
import { getApplication, getApplications } from "@/entities/instructor-application";
import { getOrder, getOrders, getRefunds, ORDER_STATUS, REFUND_STATUS, type OrderStatus } from "@/entities/order";
import { getQuestions } from "@/entities/question";
import { getUsers } from "@/entities/user";
import { UsersTable } from "@/features/manage-users";
import { QuestionForm } from "@/features/question-form";
import { ApplicationDecision } from "@/features/review-application";
import { CourseReviewPanel } from "@/features/review-course";
import { formatMoney } from "@/shared/lib";
import { env } from "@/shared/config";
import {
  ActionButton,
  Alert,
  BarList,
  ButtonLink,
  Card,
  ChipLink,
  Container,
  DataTable,
  IconBook,
  IconCart,
  IconChart,
  IconPlus,
  IconQuestion,
  IconTile,
  IconUsers,
  KeyValues,
  PageHeader,
  SelectField,
  StackedBars,
  StatCard,
  StatusPill,
  Tabs,
  Td,
  Th,
  Timeline,
} from "@/shared/ui";

export const metadata: Metadata = { title: "Administração · EduFlow" };

type SP<T extends string = string> = { searchParams: Promise<Partial<Record<T, string>>> };
type Params<T extends string> = { params: Promise<Record<T, string>> };

const linkAction = "font-semibold text-link no-underline hover:underline";

/** T30: visão geral da plataforma. */
export async function AdminOverviewPage() {
  const real = env.useMocks ? null : await getCourseMetrics("admin", { period: "30d" });
  const data = real ? { month: "Últimos 30 dias", kpis: metricCards(real.totals), pendingApplications: real.pendingApplications ?? 0 } : await getAdminOverview();
  const tiles = [
    { icon: IconUsers, title: "Gestão de usuários", text: "Altere perfis e bloqueie contas.", href: "/admin/usuarios" },
    { icon: IconUsers, title: "Solicitações de instrutor", text: `${data.pendingApplications} pedidos aguardando análise.`, href: "/admin/solicitacoes" },
    { icon: IconBook, title: "Cursos da plataforma", text: "Revise e despublique cursos irregulares.", href: "/admin/cursos" },
    { icon: IconCart, title: "Pedidos e pagamentos", text: "Acompanhe o status de cada pagamento.", href: "/admin/pedidos" },
    { icon: IconChart, title: "Métricas consolidadas", text: "Receita, vendas e conclusão por período.", href: "/admin/metricas" },
    { icon: IconQuestion, title: "Banco de questões", text: "Cadastre questões por banca e disciplina.", href: "/admin/questoes" },
  ];
  return (
    <Container className="flex flex-col gap-8 py-10">
      <PageHeader eyebrow="Administração" title="Visão geral da plataforma" subtitle={data.month} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data.kpis.map((k) => (
          <StatCard key={k.label} {...k} />
        ))}
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.title}>
            <Link href={t.href} className="flex h-full flex-col gap-2 rounded-lg border border-border bg-surface p-6 text-fg no-underline shadow-1 transition-shadow hover:shadow-2">
              <IconTile>
                <t.icon />
              </IconTile>
              <span className="mt-1 font-display text-xl font-bold">{t.title}</span>
              <span className="text-sm text-muted">{t.text}</span>
              <span className="mt-1 text-sm font-semibold text-link">Abrir →</span>
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}

/** T31. */
export async function AdminUsersPage({ searchParams }: SP) {
  if (!env.useMocks) return <RealAdminUsers params={await searchParams} />;
  const users = await getUsers();
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Usuários" title="Gestão de usuários" subtitle="4.812 contas" />
      <UsersTable initial={users} />
    </Container>
  );
}

const COURSE_TABS = [
  { href: "/admin/cursos", label: "Publicados" },
  { href: "/admin/cursos?aba=revisao", label: "Em revisão" },
  { href: "/admin/cursos?aba=despublicados", label: "Despublicados" },
];

/** T32: cursos da plataforma, com despublicar e fila de revisão. */
export async function AdminCoursesPage({ searchParams }: SP<"aba" | "decisao">) {
  const { aba, decisao } = await searchParams;
  const courses = await getPlatformCourses();
  const status = aba === "revisao" ? "REVIEW" : aba === "despublicados" ? "UNPUBLISHED" : "PUBLISHED";
  const shown = courses.filter((c) => c.status === status);
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Cursos" title="Cursos da plataforma" subtitle={`${courses.filter((c) => c.status === "PUBLISHED").length} publicados · ${courses.filter((c) => c.status === "REVIEW").length} em revisão`} />
      {decisao && (
        <Alert tone="success" title={decisao === "publicado" ? "Curso aprovado e publicado." : "Ajustes pedidos ao instrutor."}>
          {decisao === "publicado" ? "Ele já aparece no catálogo." : "O comentário está disponível para o instrutor, que pode corrigir e reenviar o curso."}
        </Alert>
      )}
      <Tabs items={COURSE_TABS} active={aba ? `/admin/cursos?aba=${aba}` : "/admin/cursos"} />
      <DataTable>
        <thead>
          <tr>
            <Th>Curso</Th>
            <Th>Instrutor</Th>
            <Th align="right">Alunos</Th>
            <Th>Situação</Th>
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
              <Td>{c.instructor}</Td>
              <Td align="right" className="font-mono text-sm">
                {env.useMocks ? c.students : "—"}
              </Td>
              <Td>
                {status === "PUBLISHED" ? (
                  <StatusPill tone={c.regular ? "success" : "error"}>{c.regular ? "Regular" : "Irregular"}</StatusPill>
                ) : (
                  <StatusPill tone={COURSE_STATUS[c.status].tone}>{COURSE_STATUS[c.status].label}</StatusPill>
                )}
              </Td>
              <Td className="whitespace-nowrap">
                <span className="flex items-center gap-4">
                  {status === "REVIEW" ? (
                    <ButtonLink href={`/admin/cursos/${c.id}/revisao`} size="sm">
                      Revisar
                    </ButtonLink>
                  ) : (
                    <>
                      {c.regular && status === "PUBLISHED" && (
                        <Link href={`/cursos/${c.slug}`} className={linkAction}>
                          Ver
                        </Link>
                      )}
                      {status === "PUBLISHED" && (
                        <ActionButton
                          endpoint={`/admin/courses/${c.id}/unpublish`}
                          variant={c.regular ? "ghost" : "danger"}
                          size="sm"
                          doneLabel="Despublicado"
                          confirm={`Despublicar “${c.title}”? Ele sai do catálogo; quem já comprou mantém o acesso.`}
                        >
                          Despublicar
                        </ActionButton>
                      )}
                    </>
                  )}
                </span>
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Container>
  );
}

/** T37: revisão antes de publicar. */
export async function AdminCourseReviewPage({ params }: Params<"id">) {
  const review = await getCourseReview((await params).id);
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Revisão antes de publicar" title={review.title} subtitle={`${review.instructor} · enviado para revisão em ${review.sentAt}`} />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-5">
          {review.draft ? (
            <>
              <Card className="flex flex-col gap-3 p-6">
                <h2 className="font-semibold">Dados do curso</h2>
                <p>{review.draft.description}</p>
                <p className="text-sm text-muted">{review.draft.audience} · {review.draft.hours} h</p>
                <p>{review.draft.priceCents === null ? "Preço pendente" : review.draft.priceCents === 0 ? "Gratuito" : formatMoney(review.draft.priceCents)}</p>
              </Card>
              {review.draft.modules.map((module) => (
                <Card key={module.id} className="flex flex-col gap-3 p-6">
                  <h2 className="font-semibold">{module.title}</h2>
                  {module.lessons.map((lesson) => (
                    <details key={lesson.id} className="border-b border-border pb-3">
                      <summary className="cursor-pointer">{lesson.title}</summary>
                      <p className="my-2 text-sm text-muted">{lesson.description}</p>
                      {lesson.assetUrl && <a href={lesson.assetUrl} className="text-link underline">{lesson.assetName}</a>}
                      {lesson.kind === "LINK" && lesson.content && <a href={lesson.content} target="_blank" rel="noreferrer" className="text-link underline">Abrir link</a>}
                      {lesson.kind === "TEXT" && <p className="whitespace-pre-wrap">{lesson.content}</p>}
                    </details>
                  ))}
                </Card>
              ))}
              {!review.ready && <Alert tone="warning" title="Curso incompleto.">Solicite os ajustes antes de publicar.</Alert>}
            </>
          ) : <>
          <Card className="px-6 py-2">
            <ul>
              {review.items.map((it) => (
                <li key={it.title} className="flex items-center gap-4 border-b border-border py-4 last:border-0">
                  <span aria-hidden="true" className={it.ok ? "size-3.5 rounded-full bg-success" : "size-3.5 rounded-full border-2 border-fg bg-accent"} />
                  <span className="flex-1">
                    <span className="block font-semibold">{it.title}</span>
                    <span className="block text-sm text-muted">{it.meta}</span>
                  </span>
                  <StatusPill tone={it.ok ? "success" : "warning"}>{it.ok ? "Conferido" : "Ajustar"}</StatusPill>
                </li>
              ))}
            </ul>
          </Card>
          <Alert tone="warning" title={review.issue.title}>
            {review.issue.text}
          </Alert>
          </>}
        </div>
        <CourseReviewPanel review={review} />
      </div>
    </Container>
  );
}

const ORDER_FILTERS: { id?: string; label: string; match?: OrderStatus[] }[] = [
  { label: "Todos" },
  { id: "pagos", label: "Pagos", match: ["PAID", "FREE"] },
  { id: "pendentes", label: "Pendentes", match: ["PENDING"] },
  { id: "recusados", label: "Recusados", match: ["DECLINED"] },
];

/** T33: pedidos e pagamentos. */
export async function AdminOrdersPage({ searchParams }: SP) {
  const params = await searchParams;
  if (!env.useMocks) return <RealAdminOrders params={params} />;
  const { status } = params;
  const orders = await getOrders();
  const filter = ORDER_FILTERS.find((f) => f.id === status);
  const shown = filter?.match ? orders.filter((o) => filter.match?.includes(o.status)) : orders;
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Pedidos" title="Pedidos e pagamentos" subtitle="Últimos 7 dias" />
      <div className="flex flex-wrap gap-2">
        {ORDER_FILTERS.map((f) => (
          <ChipLink key={f.label} href={f.id ? `?status=${f.id}` : "/admin/pedidos"} active={f.id === status}>
            {f.label}
          </ChipLink>
        ))}
        <ChipLink href="/admin/reembolsos">Reembolsos</ChipLink>
      </div>
      <DataTable>
        <thead>
          <tr>
            <Th>Pedido</Th>
            <Th>Aluno</Th>
            <Th>Curso</Th>
            <Th>Método</Th>
            <Th align="right">Valor</Th>
            <Th>Status</Th>
            <Th>
              <span className="sr-only">Ações</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {shown.map((o) => (
            <tr key={o.id}>
              <Td className="font-mono text-sm">#{o.id}</Td>
              <Td>{o.student}</Td>
              <Td>{o.courseShort}</Td>
              <Td>{o.method}</Td>
              <Td align="right" className="font-mono text-sm whitespace-nowrap">
                {formatMoney(o.amountCents)}
              </Td>
              <Td>
                <StatusPill tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</StatusPill>
              </Td>
              <Td>
                <ButtonLink href={`/admin/pedidos/${o.id}`} variant="secondary" size="sm">
                  Abrir
                </ButtonLink>
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Container>
  );
}

/** T33a: detalhe do pedido, com a linha do tempo do pagamento. */
export async function AdminOrderDetailPage({ params }: Params<"id">) {
  const { id } = await params;
  if (!env.useMocks) return <RealAdminOrderDetail id={id} />;
  const order = await getOrder(id);
  if (!order) notFound();
  const paid = order.status === "PAID" || order.status === "FREE";
  const titles: Record<OrderStatus, string> = {
    PAID: "Pagamento confirmado",
    FREE: "Matrícula com cupom 100%",
    PENDING: "Aguardando pagamento",
    DECLINED: "Pagamento recusado",
    REFUNDED: "Pedido reembolsado",
  };
  const when = `${order.date} · ${order.time}`;
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader
        eyebrow={`Pedido #${order.id}`}
        title={titles[order.status]}
        actions={
          paid && (
            <ActionButton endpoint={`/admin/orders/${order.id}/receipt`} doneLabel="Recibo reenviado">
              Reenviar recibo
            </ActionButton>
          )
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_420px]">
        <Card className="flex flex-col gap-5 p-7">
          <h2 className="font-semibold">Linha do tempo</h2>
          <Timeline
            items={[
              { title: "Pedido criado", meta: when, state: "done" },
              { title: order.method === "Pix" ? "Pix gerado (expira em 30 min)" : "Cartão enviado à operadora", meta: when, state: "done" },
              paid
                ? { title: "Pagamento confirmado pelo provedor", meta: `${order.date} · 14:05`, state: "done" }
                : order.status === "DECLINED"
                  ? { title: "Recusado pela operadora", meta: `${order.date} · 14:03`, state: "error" }
                  : { title: "Aguardando confirmação do provedor", meta: "webhook da Stripe", state: "current" },
              { title: "Matrícula liberada", meta: paid ? `${order.date} · 14:05` : "—", state: paid ? "done" : "todo" },
            ]}
          />
        </Card>
        <Card className="flex flex-col gap-4 p-6">
          <KeyValues
            rows={[
              ["Aluno", order.student],
              ["E-mail", order.email],
              ["Curso", order.courseShort],
              ["Método", order.method],
              ["Preço", formatMoney(order.priceCents)],
              ["Cupom", order.coupon ? `${order.coupon} (−${formatMoney(order.discountCents)})` : "—"],
              ["Total", formatMoney(order.amountCents)],
              ["ID no provedor", <span key="id" className="font-mono text-sm">{order.providerId || "—"}</span>],
            ]}
          />
          <StatusPill tone={ORDER_STATUS[order.status].tone} className="self-start">
            {ORDER_STATUS[order.status].label}
          </StatusPill>
        </Card>
      </div>
    </Container>
  );
}

const REFUND_FILTERS = [
  { label: "Todos" },
  { id: "automaticos", label: "Automáticos" },
  { id: "analise", label: "Em análise" },
  { id: "contestados", label: "Recusados" },
];

/** T38: reembolsos. */
export async function AdminRefundsPage({ searchParams }: SP<"tipo">) {
  const { tipo } = await searchParams;
  if (!env.useMocks) {
    const rows = await getRefundsForReview();
    const shown = rows.filter((refund) => tipo === "automaticos" ? refund.automatic :
      tipo === "analise" ? refund.status === "REQUESTED" : true);
    return <Container className="grid gap-5 py-10">
      <PageHeader title="Reembolsos" actions={<ButtonLink href="/admin/repasses" variant="secondary">Repasses e contas Connect</ButtonLink>} />
      <nav className="flex gap-2" aria-label="Filtrar reembolsos">
        <ChipLink href="/admin/reembolsos" active={!tipo}>Todos</ChipLink>
        <ChipLink href="?tipo=analise" active={tipo === "analise"}>Em análise</ChipLink>
        <ChipLink href="?tipo=automaticos" active={tipo === "automaticos"}>Automáticos</ChipLink>
      </nav>
      {shown.length === 0 && <p>Nenhum reembolso neste filtro.</p>}
      {shown.map((refund) => <Card key={refund.id} className="grid gap-3 p-5">
        <h2 className="font-semibold">{refund.course} · {refundLabels[refund.status]}</h2>
        <KeyValues rows={[["Pedido", refund.orderId], ["Tipo", refund.automatic ? "Automático" : "Análise manual"],
          ["Progresso na solicitação", `${refund.progress}%`], ["Valor", formatMoney(refund.amountCents)],
          ...(refund.reason ? [["Motivo", { NOT_AS_DESCRIBED: "Conteúdo diferente do esperado", TECHNICAL_ISSUE: "Problema técnico", GAVE_UP: "Desistência", OTHER: "Outro motivo" }[refund.reason]] as [string, string]] : []),
          ...(refund.details ? [["Detalhes", refund.details] as [string, string]] : []),
          ...(refund.note ? [["Decisão", refund.note] as [string, string]] : []),
        ]} />
        {(refund.status === "REQUESTED" || refund.status === "FAILED") && <ReviewRefund id={refund.id} failed={refund.status === "FAILED"} />}
      </Card>)}
    </Container>;
  }
  const refunds = await getRefunds();
  const shown = refunds.filter((r) =>
    tipo === "automaticos" ? r.automatic : tipo === "analise" ? r.status === "REVIEW" : tipo === "contestados" ? r.status === "DISPUTED" : true,
  );
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Pedidos" title="Reembolsos" subtitle="Dentro de 7 dias: automáticos · fora do prazo: análise por falha técnica" />
      <div className="flex flex-wrap gap-2">
        {REFUND_FILTERS.map((f) => (
          <ChipLink key={f.label} href={f.id ? `?tipo=${f.id}` : "/admin/reembolsos"} active={f.id === tipo}>
            {f.label}
          </ChipLink>
        ))}
      </div>
      <DataTable>
        <thead>
          <tr>
            <Th>Pedido</Th>
            <Th>Aluno</Th>
            <Th>Curso</Th>
            <Th>Tipo</Th>
            <Th align="right">Valor</Th>
            <Th>Situação</Th>
            <Th>
              <span className="sr-only">Ações</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.orderId}>
              <Td className="font-mono text-sm">#{r.orderId}</Td>
              <Td>{r.student}</Td>
              <Td>{r.course}</Td>
              <Td>{r.type}</Td>
              <Td align="right" className="font-mono text-sm whitespace-nowrap">
                {formatMoney(r.amountCents)}
              </Td>
              <Td>
                <StatusPill tone={REFUND_STATUS[r.status].tone}>{REFUND_STATUS[r.status].label}</StatusPill>
              </Td>
              <Td className="whitespace-nowrap">
                {r.status === "REFUNDED" ? (
                  <span className="font-mono text-xs text-muted">Automático</span>
                ) : r.status === "REVIEW" ? (
                  <span className="flex gap-2">
                    <ActionButton endpoint={`/admin/refunds/${r.orderId}/approve`} variant="ghost" size="sm" doneLabel="Aprovado" confirm="Aprovar o reembolso? O valor volta ao aluno e sai do repasse do instrutor.">
                      Aprovar
                    </ActionButton>
                    <ActionButton endpoint={`/admin/refunds/${r.orderId}/reject`} variant="ghost" size="sm" doneLabel="Recusado">
                      Recusar
                    </ActionButton>
                  </span>
                ) : (
                  <ButtonLink href={`/admin/pedidos/${r.orderId === "EF-10190" ? "EF-10425" : r.orderId}`} variant="secondary" size="sm">
                    Ver detalhes
                  </ButtonLink>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      <Alert tone="info" title="Efeitos de cada reembolso">
        Acesso removido, certificado revogado na verificação pública e valor estornado do repasse do instrutor (RN-10 e RN-12).
      </Alert>
    </Container>
  );
}

const PERIODS = ["30 dias", "6 meses", "12 meses"];

/** T34: métricas consolidadas. */
export async function AdminMetricsPage({ searchParams }: SP<"periodo" | "curso">) {
  const { periodo, curso } = await searchParams;
  if (!env.useMocks) {
    const filters = metricFilters(periodo, curso);
    const data = await getCourseMetrics("admin", filters);
    return <Container className="grid gap-6 py-10">
      <PageHeader title="Métricas consolidadas" />
      <CourseMetricsPanel data={data} filters={filters} path="/admin/metricas" admin />
    </Container>;
  }
  const data = await getAdminMetrics();
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Métricas" title="Métricas consolidadas" subtitle="Todos os cursos · dados atualizados há 2 horas" />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="flex gap-2" role="group" aria-label="Período">
          {PERIODS.map((p) => (
            <ChipLink key={p} href={`?periodo=${encodeURIComponent(p)}`} active={p === (periodo ?? "6 meses")}>
              {p}
            </ChipLink>
          ))}
        </div>
        <SelectField label={<span className="sr-only">Curso</span>} wrapperClassName="flex-1" defaultValue="todos">
          <option value="todos">Todos os cursos</option>
          <option>Escrevente Técnico Judiciário — TJ-SP</option>
          <option>Agente de Polícia Federal</option>
        </SelectField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data.kpis.map((k) => (
          <StatCard key={k.label} {...k} />
        ))}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="flex flex-col gap-3 p-6">
          <h2 className="font-semibold">Receita por área (R$ mil)</h2>
          <StackedBars labels={data.months} series={data.revenue} title="Receita mensal por área, em milhares de reais" />
        </Card>
        <Card className="flex flex-col gap-4 p-6">
          <h2 className="font-semibold">Conclusão por área</h2>
          <BarList items={data.completionByArea} />
        </Card>
      </div>
    </Container>
  );
}

/** T35: banco de questões (admin). */
export async function AdminQuestionsPage({ searchParams }: SP<"salva" | "page">) {
  const { salva, page: pageParam } = await searchParams;
  if (!env.useMocks) {
    const page = Math.min(100_000, Math.max(1, Number.parseInt(pageParam ?? "", 10) || 1));
    const bank = await loadQuestionBank({}, page);
    return (
      <Container className="grid gap-5 py-10">
        <PageHeader title="Banco de questões" subtitle={`${bank.total} questões cadastradas`}
          actions={<ButtonLink href="/admin/questoes/nova">Nova questão</ButtonLink>} />
        {salva && <Alert tone="success" title="Questão salva. Ela já aparece no banco dos alunos." />}
        {bank.items.length === 0 && <p>Nenhuma questão nesta página.</p>}
        {bank.items.map((item) => <Card key={item.id} className="grid gap-2 p-5">
          <p className="text-sm">{item.board} · {item.discipline} · {item.year}</p>
          <h2 className="whitespace-pre-wrap font-semibold">{item.statement}</h2>
          <a className="underline" href={item.sourceUrl} target="_blank" rel="noreferrer">Prova oficial</a>
        </Card>)}
        <nav className="flex gap-3" aria-label="Páginas do banco de questões">
          {page > 1 && <ButtonLink variant="secondary" href={`/admin/questoes?page=${page - 1}`}>Página anterior</ButtonLink>}
          {page * 20 < bank.total && <ButtonLink variant="secondary" href={`/admin/questoes?page=${page + 1}`}>Próxima página</ButtonLink>}
        </nav>
      </Container>
    );
  }
  const questions = await getQuestions();
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader
        eyebrow="Questões"
        title="Banco de questões"
        subtitle="12.418 questões de provas oficiais"
        actions={
          <ButtonLink href="/admin/questoes/nova">
            <IconPlus size={18} /> Nova questão
          </ButtonLink>
        }
      />
      {salva && <Alert tone="success" title="Questão salva. Ela já aparece no banco dos alunos." />}
      <form className="grid gap-4 sm:grid-cols-3">
        <SelectField label="Banca" name="banca" defaultValue="">
          <option value="">Todas</option>
          {["FGV", "Vunesp", "Cebraspe", "FCC", "Cesgranrio"].map((b) => (
            <option key={b}>{b}</option>
          ))}
        </SelectField>
        <SelectField label="Disciplina" name="disciplina" defaultValue="">
          <option value="">Todas</option>
          {[...new Set(questions.map((q) => q.discipline))].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </SelectField>
        <SelectField label="Ano" name="ano" defaultValue="">
          <option value="">Todos</option>
          {[2025, 2024, 2023].map((y) => (
            <option key={y}>{y}</option>
          ))}
        </SelectField>
      </form>
      <DataTable>
        <thead>
          <tr>
            <Th>ID</Th>
            <Th>Enunciado</Th>
            <Th>Banca</Th>
            <Th>Disciplina</Th>
            <Th>Ano</Th>
            <Th align="right">Acertos</Th>
            <Th>
              <span className="sr-only">Ações</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {questions.map((q) => (
            <tr key={q.id}>
              <Td className="font-mono text-sm">{q.id}</Td>
              <Td className="max-w-[420px] truncate">{q.statement}</Td>
              <Td>{q.board}</Td>
              <Td>{q.discipline}</Td>
              <Td>{q.year}</Td>
              <Td align="right" className="font-mono text-sm">
                {q.accuracy}%
              </Td>
              <Td>
                <ButtonLink href="/admin/questoes/nova" variant="secondary" size="sm">
                  Editar
                </ButtonLink>
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Container>
  );
}

/** T35a. */
export function AdminNewQuestionPage() {
  return (
    <Container className="py-10">
      <QuestionForm />
    </Container>
  );
}

const APP_FILTERS = [
  { label: "Em análise" },
  { id: "aprovadas", label: "Aprovadas" },
  { id: "recusadas", label: "Recusadas" },
];

/** T36: solicitações de instrutor. */
export async function AdminApplicationsPage({ searchParams }: SP<"status" | "decisao" | "email">) {
  const { status, decisao, email } = await searchParams;
  const filter = status === "aprovadas" ? "APPROVED" : status === "recusadas" ? "REJECTED" : "REVIEW";
  const shown = await getApplications(filter);
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Instrutores" title="Solicitações de instrutor" subtitle={`${shown.length} ${filter === "REVIEW" ? "em análise · prazo de resposta: 5 dias úteis" : filter === "APPROVED" ? "aprovadas" : "recusadas"}`} />
      {decisao && (
        <Alert tone="success" title={decisao === "aprovada" ? "Instrutor aprovado." : "Solicitação recusada."}>
          {email === "falhou" ? "A decisão está disponível na conta do candidato. A entrega por e-mail continua pendente."
            : decisao === "aprovada" ? "O perfil da pessoa mudou para instrutor e ela recebeu um e-mail."
              : "O candidato recebeu o motivo por e-mail e pode tentar de novo em 30 dias."}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        {APP_FILTERS.map((f) => (
          <ChipLink key={f.label} href={f.id ? `?status=${f.id}` : "/admin/solicitacoes"} active={f.id === status}>
            {f.label}
          </ChipLink>
        ))}
      </div>
      <DataTable>
        <thead>
          <tr>
            <Th>Candidato</Th>
            <Th>Área</Th>
            <Th>Experiência</Th>
            <Th>Enviada</Th>
            <Th>Prazo</Th>
            <Th>
              <span className="sr-only">Ações</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {shown.map((a, i) => (
            <tr key={a.id}>
              <Td>
                <p className="font-semibold">{a.name}</p>
                <p className="text-xs text-muted">{a.email}</p>
              </Td>
              <Td>{a.area}</Td>
              <Td className="max-w-[280px]">{a.summary}</Td>
              <Td>{a.sentAt}</Td>
              <Td>
                <StatusPill tone={a.dueTone}>{a.dueLabel}</StatusPill>
              </Td>
              <Td>
                <ButtonLink href={`/admin/solicitacoes/${a.id}`} size="sm" variant={i === 0 ? "primary" : "secondary"}>
                  {a.status === "REVIEW" ? "Analisar" : "Ver decisão"}
                </ButtonLink>
              </Td>
            </tr>
          ))}
          {shown.length === 0 && (
            <tr>
              <Td colSpan={6} className="py-10 text-center text-muted">
                Nenhuma solicitação neste filtro.
              </Td>
            </tr>
          )}
        </tbody>
      </DataTable>
    </Container>
  );
}

/** T36a: análise de uma solicitação. */
export async function AdminApplicationReviewPage({ params }: Params<"id">) {
  const app = await getApplication((await params).id);
  if (!app) notFound();
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader
        eyebrow="Solicitação de instrutor"
        title={<span className="[overflow-wrap:anywhere]">{app.name}</span>}
        subtitle={[app.area, app.boards, `Enviada em ${app.sentAt}`].filter(Boolean).join(" · ")}
        actions={<ButtonLink href="/admin/solicitacoes" variant="secondary" size="sm">Voltar às solicitações</ButtonLink>}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card className="flex min-w-0 flex-col gap-3 p-4 sm:p-6">
            <h2 className="font-display text-xl font-bold">Experiência</h2>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere] leading-relaxed text-muted">{app.experience}</p>
            <a href={app.link.startsWith("http://") || app.link.startsWith("https://") ? app.link : `https://${app.link}`} target="_blank" rel="noreferrer noopener" className="w-fit max-w-full text-sm text-link underline underline-offset-2 [overflow-wrap:anywhere]">
              {app.link}
            </a>
          </Card>
          <Card className="flex min-w-0 flex-col gap-3 p-4 sm:p-6">
            <h2 className="font-display text-xl font-bold">Aula de amostra</h2>
            {app.sample.url ? (
              <video src={app.sample.url} controls preload="metadata" aria-label="Aula de amostra" className="block aspect-video max-h-[min(55vh,28rem)] w-full rounded-md bg-code-bg object-contain" />
            ) : (
              <p className="rounded-md bg-sunken p-4 text-sm text-muted">O vídeo da aula de amostra está indisponível.</p>
            )}
            <p className="text-sm text-muted [overflow-wrap:anywhere]">
              {app.sample.file} · {app.sample.length}
            </p>
          </Card>
        </div>
        {app.status === "REVIEW" ? <ApplicationDecision applicationId={app.id} /> : (
          <Card className="flex min-w-0 flex-col gap-3 p-4 sm:p-6">
            <h2 className="font-semibold">{app.status === "APPROVED" ? "Aprovada" : "Recusada"}</h2>
            <p className="text-sm text-muted">{app.decidedAt}</p>
            {app.reason && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{app.reason}</p>}
          </Card>
        )}
      </div>
    </Container>
  );
}
