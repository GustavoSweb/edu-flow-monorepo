import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMyOrder } from "@/entities/order";
import { requireSession } from "@/entities/session";
import { formatPrice } from "@/shared/lib";
import { ButtonLink, Card, Container, IconCheck, KeyValues, ResultIcon } from "@/shared/ui";

export const metadata: Metadata = { title: "Reembolso confirmado · EduFlow" };

type Props = { params: Promise<{ id: string }> };

/** T19b: reembolso confirmado. */
export async function RefundConfirmedPage({ params }: Props) {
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
