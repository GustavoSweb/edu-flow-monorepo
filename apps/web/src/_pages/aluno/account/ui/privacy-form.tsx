"use client";

import type { PrivacyRequestDto } from "@eduflow/contracts";
import { useState, type FormEvent } from "react";
import { http } from "@/shared/api";
import { Alert, Button, Checkbox, TextField } from "@/shared/ui";

const labels = { REQUESTED: "Solicitação recebida", IN_REVIEW: "Em análise", ERASING: "Exclusão em execução", COMPLETED: "Atendimento concluído",
  DENIED: "Solicitação recusada", CANCELED: "Solicitação cancelada" };

export function PrivacyForm({ initial }: { initial: PrivacyRequestDto | null }) {
  const [entry, setEntry] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function change(path: string, init: RequestInit) {
    setBusy(true);
    setError("");
    try { setEntry(await http<PrivacyRequestDto>(path, init)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Não foi possível atualizar a solicitação."); }
    finally { setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void change("/me", { method: "DELETE", body: JSON.stringify({ password: form.get("password"), confirm: form.has("confirm") }) });
  }

  return <div className="grid gap-3">
    {error && <Alert tone="error" title={error} />}
    {entry && <div aria-live="polite" className="grid gap-1">
      <p className="font-semibold">{labels[entry.status]}</p>
      <p className="break-all text-sm">Protocolo {entry.id}</p>
      {entry.note && <p className="whitespace-pre-wrap">{entry.note}</p>}
    </div>}
    {entry?.status === "REQUESTED" && <div><Button variant="secondary" disabled={busy} onClick={() =>
      void change(`/me/deletion-request/${entry.id}/cancel`, { method: "PATCH" })}>Cancelar solicitação</Button></div>}
    {!entry || ["CANCELED", "DENIED"].includes(entry.status) ? <form onSubmit={submit} className="grid gap-3">
      <TextField type="password" name="password" label="Confirme sua senha" required autoComplete="current-password" maxLength={128} />
      <Checkbox name="confirm" label="Quero solicitar a exclusão da minha conta." required />
      <div><Button type="submit" variant="danger" disabled={busy}>Enviar solicitação</Button></div>
    </form> : null}
  </div>;
}
