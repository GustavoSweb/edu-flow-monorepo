"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { APPROVAL_CRITERIA } from "@eduflow/contracts";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { Alert, Button, Card, Checkbox, TextareaField } from "@/shared/ui";

async function decide(id: string, approved: boolean, reason: string, criteria: boolean[]) {
  if (env.useMocks) {
    await delay(500);
    return { emailSent: true };
  }
  return http<{ emailSent: boolean }>(`/admin/instructor-applications/${id}/${approved ? "approve" : "reject"}`, {
    method: "POST", body: JSON.stringify(approved ? { criteria } : { reason }),
  });
}

/** T36a: aprovar exige todos os critérios; recusar exige motivo (vai por e-mail ao candidato). */
export function ApplicationDecision({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const [checks, setChecks] = useState(APPROVAL_CRITERIA.map(() => env.useMocks));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (approved: boolean) => {
    if (approved && !checks.every(Boolean)) return setError("Para aprovar, todos os critérios precisam estar marcados.");
    if (!approved && reason.trim().length < 10) return setError("Escreva o motivo da recusa (pelo menos 10 caracteres).");
    setError(null);
    setBusy(true);
    try {
      const { emailSent } = await decide(applicationId, approved, reason, checks);
      router.push(`/admin/solicitacoes?decisao=${approved ? "aprovada" : "recusada"}${emailSent ? "" : "&email=falhou"}`);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível registrar a decisão.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-3 p-6">
        <h2 className="font-semibold">Critérios</h2>
        {APPROVAL_CRITERIA.map((c, i) => (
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
