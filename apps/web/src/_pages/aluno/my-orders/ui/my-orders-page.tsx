import type { Metadata } from "next";
import { getMyOrders, ORDER_STATUS } from "@/entities/order";
import { formatMoney } from "@/shared/lib";
import { Alert, ButtonLink, Container, DataTable, PageHeader, StatusPill, Td, Th } from "@/shared/ui";

export const metadata: Metadata = { title: "Meus pedidos · EduFlow" };

/** T19: pedidos do aluno, com reembolso em até 7 dias. */
export async function MyOrdersPage() {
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
