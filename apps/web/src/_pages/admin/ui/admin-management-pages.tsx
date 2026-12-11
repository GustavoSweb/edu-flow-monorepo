import { AdminOrdersQuerySchema, AdminUsersQuerySchema, type AdminOrderStatus, type AdminOrdersQuery, type AdminUsersQuery } from "@eduflow/contracts";
import { ROLE_LABEL } from "@/entities/user";
import { refundLabels } from "@/entities/settlement";
import { requireSession } from "@/entities/session";
import { formatMoney } from "@/shared/lib";
import { Alert, Button, ButtonLink, Card, Container, DataTable, KeyValues, PageHeader, SelectField, StatusPill, Td, TextField, Th, Timeline, type Tone } from "@/shared/ui";
import { adminQuery, listAdminOrders, listAdminUsers, loadAdminOrder } from "../api/admin-management-api";
import { AdminUserActions, ReceiptButton } from "./admin-management-actions";

const statuses: Record<AdminOrderStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "Aguardando pagamento", tone: "warning" }, PAID: { label: "Pago", tone: "success" },
  FREE: { label: "Gratuito", tone: "success" }, CANCELED: { label: "Cancelado", tone: "neutral" },
  DECLINED: { label: "Pagamento recusado", tone: "error" }, REFUND_REQUESTED: { label: "Reembolso solicitado", tone: "warning" },
  REFUNDED: { label: "Reembolsado", tone: "neutral" },
};
const methods = { PIX: "Pix", CARD: "Cartão", FREE: "Gratuito" };
const day = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const displayDate = (value: string | null) => value ? dateTime.format(new Date(value)) : "—";
const clean = (values: Record<string, string | undefined>) => Object.fromEntries(Object.entries(values).filter(([, value]) => Boolean(value)));

function Pagination({ path, query, pageSize, total }: {
  path: string; query: AdminUsersQuery | AdminOrdersQuery; pageSize: number; total: number;
}) {
  const { page } = query;
  return <nav aria-label="Paginação" className="flex flex-wrap items-center gap-3">
    <span className="text-sm text-muted">Página {page} · {total.toLocaleString("pt-BR")} resultados</span>
    {page > 1 && <ButtonLink variant="secondary" size="sm" href={`${path}?${adminQuery({ ...query, page: page - 1 })}`}>Página anterior</ButtonLink>}
    {page * pageSize < total && <ButtonLink variant="secondary" size="sm" href={`${path}?${adminQuery({ ...query, page: page + 1 })}`}>Próxima página</ButtonLink>}
  </nav>;
}

export async function RealAdminUsers({ params }: { params: Record<string, string | undefined> }) {
  const result = AdminUsersQuerySchema.safeParse(clean(params));
  const filters = result.success ? result.data : { page: 1 };
  const [user, list] = await Promise.all([requireSession(), listAdminUsers(filters)]);
  return <Container className="grid gap-5 py-10">
    <PageHeader title="Gestão de usuários" actions={<ButtonLink href="/admin/solicitacoes" variant="secondary">Solicitações de instrutor</ButtonLink>} />
    {!result.success && <Alert tone="warning" title="Revise os filtros de usuários." />}
    <form action="/admin/usuarios" className="flex flex-wrap items-end gap-3">
      <TextField label="Buscar por nome ou e-mail" name="q" defaultValue={filters.q ?? ""} maxLength={150} />
      <SelectField label="Perfil" name="role" defaultValue={filters.role ?? ""}>
        <option value="">Todos os perfis</option>
        {Object.entries(ROLE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SelectField>
      <SelectField label="Situação" name="status" defaultValue={filters.status ?? ""}>
        <option value="">Todas as contas</option><option value="ACTIVE">Ativas</option><option value="BLOCKED">Bloqueadas</option>
      </SelectField>
      <Button type="submit">Filtrar</Button>
      <ButtonLink href="/admin/usuarios" variant="secondary">Limpar</ButtonLink>
    </form>
    {list.items.length ? <DataTable>
      <thead><tr><Th>Nome</Th><Th>Perfil</Th><Th>Situação</Th><Th>Cadastro</Th><Th>Ações</Th></tr></thead>
      <tbody>{list.items.map((item) => <tr key={item.id}>
        <Td><p className="font-semibold">{item.name}</p><p className="text-sm text-muted">{item.email}</p></Td>
        <Td>{ROLE_LABEL[item.role]}</Td>
        <Td><StatusPill tone={item.blockedAt ? "error" : "success"}>{item.blockedAt ? "Bloqueada" : "Ativa"}</StatusPill></Td>
        <Td>{day.format(new Date(item.createdAt))}</Td>
        <Td><AdminUserActions user={item} ownAccount={item.id === user.id} /></Td>
      </tr>)}</tbody>
    </DataTable> : <p>Nenhum usuário encontrado.</p>}
    <Pagination path="/admin/usuarios" query={filters} {...list} />
  </Container>;
}

export async function RealAdminOrders({ params }: { params: Record<string, string | undefined> }) {
  const result = AdminOrdersQuerySchema.safeParse(clean(params));
  const filters = result.success ? result.data : { page: 1 };
  const list = await listAdminOrders(filters);
  return <Container className="grid gap-5 py-10">
    <PageHeader title="Pedidos e pagamentos" actions={<ButtonLink href="/admin/reembolsos" variant="secondary">Reembolsos</ButtonLink>} />
    {!result.success && <Alert tone="warning" title="Revise os filtros. A data final deve ser igual ou posterior à inicial." />}
    <form action="/admin/pedidos" className="flex flex-wrap items-end gap-3">
      <TextField label="Buscar por pedido, aluno ou curso" name="q" defaultValue={filters.q ?? ""} maxLength={150} />
      <SelectField label="Situação" name="status" defaultValue={filters.status ?? ""}>
        <option value="">Todas as situações</option>
        {Object.entries(statuses).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
      </SelectField>
      <SelectField label="Método" name="method" defaultValue={filters.method ?? ""}>
        <option value="">Todos os métodos</option>
        {Object.entries(methods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </SelectField>
      <TextField label="Criado a partir de" type="date" name="from" defaultValue={filters.from} />
      <TextField label="Criado até" type="date" name="to" defaultValue={filters.to} />
      <Button type="submit">Filtrar</Button>
      <ButtonLink href="/admin/pedidos" variant="secondary">Limpar</ButtonLink>
    </form>
    {list.items.length ? <DataTable>
      <thead><tr><Th>Pedido</Th><Th>Aluno</Th><Th>Curso</Th><Th>Método</Th><Th align="right">Valor</Th><Th>Situação</Th><Th>Detalhes</Th></tr></thead>
      <tbody>{list.items.map((order) => <tr key={order.id}>
        <Td><span className="font-mono" title={order.id}>{order.id.slice(0, 8)}</span><p className="text-sm text-muted">{day.format(new Date(order.createdAt))}</p></Td>
        <Td>{order.buyer.name}<p className="text-sm text-muted">{order.buyer.email}</p></Td><Td>{order.course}</Td>
        <Td>{methods[order.method]}</Td><Td align="right" className="whitespace-nowrap">{formatMoney(order.totalCents)}</Td>
        <Td><StatusPill tone={statuses[order.status].tone}>{statuses[order.status].label}</StatusPill></Td>
        <Td><ButtonLink href={`/admin/pedidos/${order.id}`} variant="secondary" size="sm">Abrir</ButtonLink></Td>
      </tr>)}</tbody>
    </DataTable> : <p>Nenhum pedido encontrado.</p>}
    <Pagination path="/admin/pedidos" query={filters} {...list} />
  </Container>;
}

export async function RealAdminOrderDetail({ id }: { id: string }) {
  const order = await loadAdminOrder(id);
  const status = statuses[order.status];
  const paid = order.status === "PAID" || order.status === "FREE";
  const refund = order.refund;
  const enrollment = order.enrollment;
  const events = [
    { title: "Pedido criado", at: order.createdAt, state: "done" as const },
    ...(order.paymentFailedAt ? [{ title: "Tentativa de pagamento recusada", at: order.paymentFailedAt, state: "error" as const }] : []),
    ...(order.confirmedAt ? [{ title: order.method === "FREE" ? "Pedido gratuito confirmado" : "Pagamento confirmado", at: order.confirmedAt, state: "done" as const }] : []),
    ...(enrollment ? [{ title: "Matrícula liberada", at: enrollment.enrolledAt, state: "done" as const }] : []),
    ...(refund ? [{ title: "Reembolso solicitado", at: refund.requestedAt, state: "done" as const }] : []),
    ...(refund?.resolvedAt ? [{ title: refundLabels[refund.status], at: refund.resolvedAt, state: "done" as const }] : []),
    ...(enrollment?.revokedAt ? [{ title: "Matrícula revogada", at: enrollment.revokedAt, state: "done" as const }] : []),
    ...(order.canceledAt ? [{ title: "Pedido cancelado", at: order.canceledAt, state: "done" as const }] : []),
  ].sort((a, b) => a.at.localeCompare(b.at));
  return <Container className="grid gap-5 py-10">
    <PageHeader title={status.label} subtitle={`Pedido ${order.id}`}
      actions={<ButtonLink href="/admin/pedidos" variant="secondary">Voltar para pedidos</ButtonLink>} />
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_420px]">
      <Card className="grid gap-4 p-6">
        <h2 className="font-semibold">Linha do tempo</h2>
        <Timeline items={events.map(({ at, ...event }) => ({ ...event, meta: displayDate(at) }))} />
        {order.status === "DECLINED" && <Alert tone="warning" title="O pedido segue aberto para uma nova tentativa de pagamento." />}
        {refund && <ButtonLink href="/admin/reembolsos" variant="secondary">Consultar reembolsos</ButtonLink>}
      </Card>
      <Card className="grid gap-4 p-6">
        <KeyValues rows={[
          ["Aluno", order.buyer.name], ["E-mail", order.buyer.email], ["Curso", order.course], ["Método", methods[order.method]],
          ["Preço", formatMoney(order.originalCents)], ["Cupom", order.coupon ?? "—"], ["Desconto", formatMoney(order.discountCents)],
          ["Total", formatMoney(order.totalCents)], ["ID na Stripe", <span key="stripe" className="break-all font-mono text-sm">{order.stripeIntentId ?? "—"}</span>],
          ["Prazo do pagamento", displayDate(order.expiresAt)], ["Acesso até", displayDate(enrollment?.accessUntil ?? null)],
          ["Comprovante", order.receipt?.pending ? "Na fila de envio" : order.receipt?.sentAt ? displayDate(order.receipt.sentAt) : "Sem registro de envio"],
        ]} />
        {paid && <ReceiptButton id={order.id} />}
      </Card>
    </div>
  </Container>;
}
