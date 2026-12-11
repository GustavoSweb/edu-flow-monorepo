"use client";

import type { OrderDto } from "@eduflow/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiRequestError, http } from "@/shared/api";
import { formatPrice } from "@/shared/lib";
import { Alert, ButtonLink, KeyValues } from "@/shared/ui";

const methods = { PIX: "Pix", CARD: "Cartão", FREE: "Matrícula gratuita" };

export function OrderStatus({ initial }: { initial: OrderDto }) {
  const router = useRouter();
  const [order, setOrder] = useState(initial);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (order.status !== "PENDING") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const updated = await http<OrderDto>(`/orders/${initial.id}`, { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        setOrder(updated);
        setError(false);
        if (updated.status === "PENDING") timer = setTimeout(refresh, 4000);
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof ApiRequestError && failure.status === 401) router.refresh();
        setError(true);
        timer = setTimeout(refresh, 8000);
      }
    }
    timer = setTimeout(refresh, 3000);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [initial.id, order.status, router]);

  const enrolled = order.status === "PAID" || order.status === "FREE";
  const titles = { PAID: "Matrícula confirmada", FREE: "Matrícula confirmada", CANCELED: "Pedido cancelado",
    PENDING: "Aguardando confirmação", REFUND_REQUESTED: "Reembolso solicitado", REFUNDED: "Pedido reembolsado" };
  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-bold">{titles[order.status]}</h1>
      {order.status === "PENDING" && <Alert tone="info" title="Seu acesso será liberado após a confirmação do pagamento." />}
      {error && <p role="status" className="text-sm text-muted">A consulta será repetida automaticamente.</p>}
      <KeyValues rows={[
        ["Pedido", order.id], ["Curso", order.courseTitle], ["Pagamento", methods[order.method]],
        ["Total", formatPrice(order.totalCents)],
        ...(order.accessUntil ? [["Acesso até", new Date(order.accessUntil).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })] as [string, string]] : []),
      ]} />
      <div className="flex flex-wrap gap-3">
        {enrolled && <ButtonLink href={`/meus-cursos/${order.courseSlug}`}>Abrir curso</ButtonLink>}
        {order.status === "CANCELED" && <ButtonLink href={`/checkout/${order.courseSlug}`}>Fazer novo pedido</ButtonLink>}
        <ButtonLink href="/pedidos" variant="secondary">Meus pedidos</ButtonLink>
      </div>
    </section>
  );
}
