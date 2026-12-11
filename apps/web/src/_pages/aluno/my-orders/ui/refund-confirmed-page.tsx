import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMyOrder } from "@/entities/order";
import { getRefund, refundLabels } from "@/entities/settlement";
import { env } from "@/shared/config";
import { requireSession } from "@/entities/session";
import { formatPrice } from "@/shared/lib";
import { ButtonLink, Card, Container, IconCheck, KeyValues, ResultIcon } from "@/shared/ui";

export const metadata: Metadata = { title: "Reembolso confirmado · EduFlow" };

type Props = { params: Promise<{ id: string }> };

/** T19b: reembolso confirmado. */
export async function RefundConfirmedPage({ params }: Props) {
  if (!env.useMocks) {
    const { id } = await params;
    const refund = await getRefund(id);
    if (!refund) notFound();
    return <Container className="grid max-w-[640px] gap-5 py-16">
      <h1 className="font-display text-3xl font-bold">{refundLabels[refund.status]}</h1>
      <KeyValues rows={[["Curso", refund.course], ["Valor", formatPrice(refund.amountCents)],
        ["Tipo", refund.automatic ? "Automático" : "Análise da equipe"],
        ...(refund.note ? [["Decisão", refund.note] as [string, string]] : []),
      ]} />
      {refund.status === "COMPLETED" && <p>O valor foi estornado pelo meio de pagamento original. O acesso ao curso e o certificado deste pedido foram revogados.</p>}
      <div className="flex gap-3">
        <ButtonLink href="/pedidos" variant="secondary">Meus pedidos</ButtonLink>
        <ButtonLink href={`/pedidos/${id}/reembolso/confirmado`} variant="secondary">Consultar situação</ButtonLink>
      </div>
    </Container>;
  }
  const [order, user] = await Promise.all([getMyOrder((await params).id), requireSession()]);
  if (!order) notFound();
  return (
    <Container className="flex max-w-[600px] flex-col items-center gap-5 py-20 text-center">
      <ResultIcon>
        <IconCheck size={40} />
      </ResultIcon>
      <h1 className="font-display text-4xl font-bold">Reembolso confirmado.</h1>
      <p className="text-lg text-muted">
        Devolvemos {formatPrice(order.amountCents)} por {order.method === "Pix" ? "Pix para a mesma chave do pagamento. Pode levar até 1 dia útil para aparecer no seu banco." : "estorno no cartão. Aparece na próxima fatura ou na seguinte."}
      </p>
      <Card className="w-full p-6 text-left">
        <KeyValues
          rows={[
            ["Pedido", `#${order.id} · Reembolsado`],
            ["Acesso ao curso", "Removido"],
            ["Certificado", "Não havia certificado emitido"],
            ["Comprovante", `enviado para ${user.email}`],
          ]}
        />
      </Card>
      <ButtonLink href="/meus-cursos" size="lg">
        Voltar para meus cursos
      </ButtonLink>
    </Container>
  );
}
