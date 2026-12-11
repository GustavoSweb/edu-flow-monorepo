"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { http } from "@/shared/api";
import { Button, SelectField, TextField } from "@/shared/ui";

export function ReviewRetentionTask({ id }: { id: string }) {
  const router = useRouter();
  const [outcome, setOutcome] = useState("DISCARDED");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const reviewAt = outcome === "REQUIRED_RETENTION"
        ? new Date(String(form.get("reviewAt"))).toISOString() : undefined;
      await http(`/admin/privacy/retention/${id}`, {
        method: "PATCH", body: JSON.stringify({ outcome, evidence: form.get("evidence"), reviewAt }),
      });
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível registrar a verificação.");
    } finally {
      setBusy(false);
    }
  }
  return <form className="grid gap-3" onSubmit={submit}>
    <SelectField label="Resultado verificado" value={outcome} onChange={(event) => setOutcome(event.target.value)}>
      <option value="DISCARDED">Descarte confirmado</option>
      <option value="NOT_FOUND">Nenhum registro encontrado</option>
      <option value="REQUIRED_RETENTION">Conservação obrigatória confirmada</option>
    </SelectField>
    <TextField label="Identificador da evidência, sem dados pessoais" name="evidence" pattern={"[A-Za-z0-9._:/\\-]{3,120}"} required />
    {outcome === "REQUIRED_RETENTION" && <TextField label="Revisar em (horário local)" name="reviewAt" type="datetime-local" required />}
    {error && <p role="alert" className="text-sm text-error">{error}</p>}
    <div><Button type="submit" disabled={busy}>Registrar verificação</Button></div>
  </form>;
}
