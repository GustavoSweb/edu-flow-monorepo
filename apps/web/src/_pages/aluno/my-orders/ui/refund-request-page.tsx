import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMyOrder } from "@/entities/order";
import { RequestRefundForm } from "@/features/request-refund";
import { formatMoney } from "@/shared/lib";
import { Alert, ButtonLink, Card, Container, KeyValues } from "@/shared/ui";

export const metadata: Metadata = { title: "Pedir reembolso · EduFlow" };

type Props = { params: Promise<{ id: string }> };

/** T19a: pedir reembolso. */
export async function RefundRequestPage({ params }: Props) {
  const order = await getMyOrder((await params).id);
  if (!order) notFound();

  return (
    <Container className="py-12">
      <Card className="mx-auto flex max-w-[640px] flex-col gap-6 p-8">
        <div>
          <p className="font-mono text-xs font-semibold tracking-[0.14em] text-muted uppercase">Pedido #{order.id}</p>
          <h1 className="mt-3 font-display text-3xl font-bold">Pedir reembolso</h1>
        </div>
        <KeyValues
          className="rounded-lg border border-border bg-sunken p-5"
          rows={[
            ["Curso", order.course],
            ["Pago em", `${order.date} · ${order.method}`],
            ["Valor a devolver", formatMoney(order.amountCents)],
            ["Prazo", `até ${order.refundUntil}`],
          ]}
        />
        {order.refundable ? (
          <RequestRefundForm orderId={order.id} />
        ) : (
          <>
            <Alert tone="warning" title="O prazo de 7 dias deste pedido já terminou.">
              Depois do prazo, o reembolso só é possível por falha técnica da plataforma. Fale com o suporte descrevendo o problema.
            </Alert>
            <ButtonLink href="/pedidos" variant="secondary" className="self-start">
              Voltar para meus pedidos
            </ButtonLink>
          </>
        )}
      </Card>
    </Container>
  );
}
