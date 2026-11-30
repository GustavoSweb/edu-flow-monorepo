"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { Alert, Button, Card, Checkbox, TextareaField } from "@/shared/ui";

const CRITERIA = ["Experiência comprovável", "Áudio e imagem adequados", "Didática clara", "Termos aceitos"];

async function decide(id: string, approved: boolean, reason: string) {
  if (env.useMocks) return delay(500);
  await http(`/admin/instructor-applications/${id}/${approved ? "approve" : "reject"}`, { method: "POST", body: JSON.stringify({ reason }) });
}

/** T36a: aprovar exige todos os critérios; recusar exige motivo (vai por e-mail ao candidato). */
export function ApplicationDecision({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const [checks, setChecks] = useState(CRITERIA.map(() => true));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (approved: boolean) => {
    if (approved && !checks.every(Boolean)) return setError("Para aprovar, todos os critérios precisam estar marcados.");
    if (!approved && reason.trim().length < 10) return setError("Escreva o motivo da recusa (pelo menos 10 caracteres).");
    setError(null);
    setBusy(true);
    await decide(applicationId, approved, reason);
    router.push(`/admin/solicitacoes?decisao=${approved ? "aprovada" : "recusada"}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-3 p-6">
        <h2 className="font-semibold">Critérios</h2>
        {CRITERIA.map((c, i) => (
          <Checkbox key={c} label={c} checked={checks[i]} onChange={(e) => setChecks((cs) => cs.map((v, j) => (j === i ? e.target.checked : v)))} />
        ))}
      </Card>
      <Card className="flex flex-col gap-4 p-6">
        <h2 className="font-semibold">Decisão</h2>
        <TextareaField
          label="Motivo (obrigatório para recusar)"
          rows={3}
          placeholder="Escreva o motivo para o candidato"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        {error && <Alert tone="error" title={error} />}
        <div className="flex flex-wrap gap-3">
          <Button disabled={busy} onClick={() => send(true)}>
            Aprovar instrutor
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => send(false)}>
            Recusar
          </Button>
        </div>
      </Card>
    </div>
  );
}
