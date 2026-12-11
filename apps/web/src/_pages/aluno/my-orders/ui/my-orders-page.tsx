import type { Metadata } from "next";
import type { CourseSubscriptionDto } from "@eduflow/contracts";
import { getOrdersForBuyer } from "@/entities/checkout-order";
import { getMyOrders, ORDER_STATUS } from "@/entities/order";
import { formatMoney } from "@/shared/lib";
import { env } from "@/shared/config";
import { CancelOrder, CourseSubscriptionAction } from "@/features/checkout-payment";
import { authenticatedHttp } from "@/shared/server-api";
import { Alert, ButtonLink, Container, DataTable, PageHeader, StatusPill, Td, Th } from "@/shared/ui";

export const metadata: Metadata = { title: "Meus pedidos · EduFlow" };

const labels = { PENDING: "Pendente", PAID: "Pago", FREE: "Gratuito", CANCELED: "Cancelado", REFUND_REQUESTED: "Reembolso solicitado", REFUNDED: "Reembolsado" } as const;
const subscriptionLabels = { PENDING: "Aguardando pagamento", ACTIVE: "Ativa", ENDING: "Renovação cancelada", ENDED: "Encerrada" } as const;

async function RealOrdersPage() {
  const [orders, subscriptions] = await Promise.all([
    getOrdersForBuyer(), authenticatedHttp<CourseSubscriptionDto[]>("/subscriptions"),
  ]);
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader title="Meus pedidos" />
      {subscriptions.length > 0 && <section className="grid gap-3" aria-label="Assinaturas">
        <h2 className="font-semibold">Assinaturas</h2>
        {subscriptions.map((subscription) => <article key={subscription.id} className="grid gap-3 rounded-lg border border-border bg-surface p-5">
          <h3 className="font-semibold">{subscription.courseTitle}</h3>
          <p className="text-sm text-muted">{subscriptionLabels[subscription.status]} · {formatMoney(subscription.monthlyCents)} por mês</p>
          {subscription.paidThrough && <p className="text-sm text-muted">Último período pago até {new Date(subscription.paidThrough).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>}
          {subscription.status === "PENDING" && <CourseSubscriptionAction slug={subscription.courseSlug} label="Retomar assinatura" />}
          {(subscription.status === "ACTIVE" || subscription.status === "PENDING") &&
            <CourseSubscriptionAction slug={subscription.courseSlug} cancelId={subscription.id}
              label={subscription.status === "ACTIVE" ? "Cancelar renovação" : "Cancelar tentativa"} />}
        </article>)}
      </section>}
      {orders.length === 0 && <p>Você ainda não fez nenhum pedido.</p>}
      {orders.map((order) => (
        <article key={order.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-5">
          <div>
            <h2 className="font-semibold">{order.courseTitle}</h2>
            <p className="text-sm text-muted">{labels[order.status]} · {formatMoney(order.totalCents)}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {order.status === "PENDING" && (
              <>
                <ButtonLink href={`/checkout/${order.courseSlug}?pedido=${order.id}`} size="sm">Retomar pagamento</ButtonLink>
                <CancelOrder id={order.id} />
              </>
            )}
            {order.status === "PAID" && !order.refundStatus && <ButtonLink variant="secondary" size="sm" href={`/pedidos/${order.id}/reembolso`}>Pedir reembolso</ButtonLink>}
            {order.refundStatus &&
              <ButtonLink variant="secondary" size="sm" href={`/pedidos/${order.id}/reembolso/confirmado`}>Acompanhar reembolso</ButtonLink>}
            <ButtonLink variant="secondary" size="sm" href={`/checkout/${order.courseSlug}/confirmado?pedido=${order.id}`}>Ver pedido</ButtonLink>
          </div>
        </article>
      ))}
    </Container>
  );
}

/** T19: pedidos do aluno, com reembolso em até 7 dias. */
export async function MyOrdersPage() {
  if (!env.useMocks) return <RealOrdersPage />;
  const orders = await getMyOrders();
  const refundable = orders.find((o) => o.refundable);
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Conta" title="Meus pedidos" subtitle="Você pode pedir reembolso em até 7 dias após a compra, sem precisar justificar." />
      <DataTable>
        <thead>
          <tr>
            <Th>Pedido</Th>
            <Th>Curso</Th>
            <Th>Data</Th>
            <Th align="right">Valor</Th>
            <Th>Situação</Th>
            <Th>
              <span className="sr-only">Ações</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <Td className="font-mono text-sm">#{o.id}</Td>
              <Td>{o.course}</Td>
              <Td>{o.date}</Td>
              <Td align="right" className="font-mono text-sm whitespace-nowrap">
                {formatMoney(o.amountCents)}
              </Td>
              <Td>
                <StatusPill tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</StatusPill>
              </Td>
              <Td>
                {o.refundable ? (
                  <ButtonLink href={`/pedidos/${o.id}/reembolso`} variant="secondary" size="sm">
                    Pedir reembolso
                  </ButtonLink>
                ) : o.status === "PAID" ? (
                  <span className="font-mono text-xs text-muted">Prazo encerrado</span>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      {refundable && (
        <Alert tone="info" title={`Reembolso disponível até ${refundable.refundUntil}`}>
          Para o pedido #{refundable.id}. Depois desse prazo, o reembolso só é possível por falha técnica da plataforma.
        </Alert>
      )}
    </Container>
  );
}
