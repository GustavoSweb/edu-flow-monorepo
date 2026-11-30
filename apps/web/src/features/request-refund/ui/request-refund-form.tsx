"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { Alert, Button, ButtonLink, SelectField } from "@/shared/ui";

const REASONS = ["Comprei o curso errado", "O conteúdo não era o que eu esperava", "Problema técnico para assistir", "Vou estudar mais tarde", "Outro motivo"];

async function requestRefund(orderId: string, reason: string) {
  if (env.useMocks) return delay(700);
  await http(`/me/orders/${orderId}/refund`, { method: "POST", body: JSON.stringify({ reason: reason || undefined }) });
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
      await requestRefund(orderId, String(new FormData(e.currentTarget).get("reason") ?? ""));
      router.push(`/pedidos/${orderId}/reembolso/confirmado`);
    } catch {
      setError("Não foi possível pedir o reembolso agora. Tente de novo em instantes.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      {error && <Alert tone="error" title={error} />}
      <SelectField label="Motivo (opcional)" name="reason" defaultValue="" hint="Ajuda a melhorar os cursos. Não interfere no reembolso.">
        <option value="">Escolha um motivo</option>
        {REASONS.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </SelectField>
      <Alert tone="warning" title="Ao confirmar, você perde o acesso ao curso.">
        Se já tiver certificado deste curso, ele será revogado. Seu progresso fica guardado caso compre de novo.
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
