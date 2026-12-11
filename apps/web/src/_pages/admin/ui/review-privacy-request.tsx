"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { http } from "@/shared/api";
import { Button, Checkbox, SelectField, TextareaField } from "@/shared/ui";

export function ReviewPrivacyRequest({ id, initial, successors }: {
  id: string; initial: "REQUESTED" | "IN_REVIEW"; successors: { id: string; name: string; email: string }[];
}) {
  const router = useRouter();
  const [action, setAction] = useState<"APPROVE" | "DENY">("APPROVE");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const body = initial === "REQUESTED" ? { action: "REVIEW" } : action === "DENY" ? { action, note: form.get("note") }
        : { action, confirm: form.has("confirm"), successorId: String(form.get("successorId") ?? "").trim() || undefined };
      await http(`/admin/privacy/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível atualizar a solicitação.");
    } finally { setBusy(false); }
  }
  return <form className="grid gap-3" onSubmit={submit}>
    {initial === "IN_REVIEW" && <>
      <SelectField label="Decisão" value={action} onChange={(event) => setAction(event.target.value === "DENY" ? "DENY" : "APPROVE")}>
        <option value="APPROVE">Aprovar e executar exclusão</option><option value="DENY">Recusar solicitação</option>
      </SelectField>
      {action === "DENY" ? <TextareaField name="note" label="Resposta ao titular" minLength={10} maxLength={1500} required /> : <>
        <SelectField name="successorId" label="Instrutor sucessor, se houver cursos">
          <option value="">Selecione se necessário</option>
          {successors.map(({ id, name, email }) => <option key={id} value={id}>{name} · {email}</option>)}
        </SelectField>
        <Checkbox name="confirm" required label="Confirmo a exclusão definitiva da conta e a conservação dos registros obrigatórios." />
      </>}
    </>}
    {error && <p role="alert" className="text-sm text-error">{error}</p>}
    <div><Button type="submit" disabled={busy}>{initial === "REQUESTED" ? "Iniciar análise" : "Registrar decisão"}</Button></div>
  </form>;
}
