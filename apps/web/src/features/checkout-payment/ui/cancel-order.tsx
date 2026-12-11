"use client";

import type { OrderDto } from "@eduflow/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { http } from "@/shared/api";
import { Alert, Button } from "@/shared/ui";

export function CancelOrder({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      const order = await http<OrderDto>(`/orders/${id}/cancel`, { method: "POST" });
      if (order.status === "PENDING") setError("O pagamento está em processamento. Aguarde a confirmação.");
      else router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível cancelar o pedido.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" size="sm" disabled={busy} onClick={() => void cancel()}>{busy ? "Cancelando…" : "Cancelar pedido"}</Button>
      {error && <Alert tone="warning" title={error} />}
    </div>
  );
}
