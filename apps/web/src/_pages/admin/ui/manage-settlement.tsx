"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { http } from "@/shared/api";
import { Alert, Button, TextField } from "@/shared/ui";

export function ReviewRefund({ id, failed }: { id: string; failed: boolean }) {
  const router = useRouter();
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rejecting && !window.confirm("Enviar este reembolso para estorno na Stripe?")) return;
    const note = new FormData(event.currentTarget).get("note");
    setBusy(true);
    setError("");
    try {
      await http(`/admin/refunds/${id}/${rejecting ? "reject" : "approve"}`, {
        method: "POST", body: JSON.stringify(rejecting ? { note } : {}),
      });
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Falha ao registrar a decisão.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="flex flex-wrap items-end gap-3" onSubmit={decide}>
    {rejecting && <TextField label="Motivo da recusa" name="note" required minLength={10} maxLength={2000} />}
    <Button type="submit" disabled={busy}>{rejecting ? "Confirmar recusa" : failed ? "Tentar estorno novamente" : "Aprovar reembolso"}</Button>
    <Button type="button" variant="secondary" disabled={busy} onClick={() => setRejecting(!rejecting)}>
      {rejecting ? "Cancelar" : "Recusar"}
    </Button>
    {error && <Alert tone="error" title={error} />}
  </form>;
}

export function LinkConnectAccount({ id, accountId }: { id: string; accountId: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("accountId");
    setBusy(true);
    setMessage("");
    try {
      await http(`/admin/connect-accounts/${id}`, { method: "PUT", body: JSON.stringify({ accountId: value }) });
      setMessage("Conta vinculada.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Falha ao vincular a conta.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
    <TextField label="Conta Stripe Connect" name="accountId" defaultValue={accountId ?? ""} placeholder="acct_…" required />
    <Button type="submit" disabled={busy}>Vincular</Button>
    {message && <p role="status" className="w-full text-sm">{message}</p>}
  </form>;
}
