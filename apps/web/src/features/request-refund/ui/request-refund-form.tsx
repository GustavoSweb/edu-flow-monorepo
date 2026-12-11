"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { Alert, Button, ButtonLink, SelectField } from "@/shared/ui";

const REASONS = [
  ["OTHER", "Comprei o curso errado"], ["NOT_AS_DESCRIBED", "O conteúdo não era o que eu esperava"],
  ["TECHNICAL_ISSUE", "Problema técnico para assistir"], ["GAVE_UP", "Vou estudar mais tarde"], ["OTHER", "Outro motivo"],
];

async function requestRefund(orderId: string, reason: string, details: string) {
  if (env.useMocks) return delay(700);
  await http(`/orders/${orderId}/refund`, { method: "POST", body: JSON.stringify({ reason: reason || undefined, details: details || undefined }) });
}

/** T19a: dentro de 7 dias o reembolso é automático; o motivo é opcional e não interfere. */
export function RequestRefundForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const form = new FormData(e.currentTarget);
      await requestRefund(orderId, String(form.get("reason") ?? ""), String(form.get("details") ?? ""));
      router.push(`/pedidos/${orderId}/reembolso/confirmado`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível pedir o reembolso agora.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      {error && <Alert tone="error" title={error} />}
      <SelectField label="Motivo (opcional)" name="reason" defaultValue="" hint="Ajuda a melhorar os cursos. Não interfere no reembolso.">
        <option value="">Escolha um motivo</option>
        {REASONS.map(([code, label]) => (
          <option key={label} value={code}>{label}</option>
        ))}
      </SelectField>
      <label className="grid gap-2 text-sm font-semibold">Detalhes (opcional)
        <textarea name="details" rows={3} maxLength={2000} className="rounded-md border border-border bg-surface p-3" />
      </label>
      <Alert tone="warning" title="O acesso termina quando o estorno for confirmado.">
        O certificado deste pedido será revogado. Seu progresso fica guardado caso compre de novo.
      </Alert>
      <p className="text-sm text-muted">O valor volta pelo mesmo meio de pagamento: Pix em até 1 dia útil; cartão na próxima fatura ou na seguinte.</p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="danger" disabled={busy}>
          {busy ? "Confirmando…" : "Confirmar reembolso"}
        </Button>
        <ButtonLink href="/pedidos" variant="secondary">
          Manter o curso
        </ButtonLink>
      </div>
    </form>
  );
}
