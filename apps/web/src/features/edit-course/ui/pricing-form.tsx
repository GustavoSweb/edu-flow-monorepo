"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CourseDraft } from "@/entities/course-authoring";
import { env } from "@/shared/config";
import { cn } from "@/shared/lib";
import { Alert, Button, ButtonLink, Card, Checkbox, SelectField, TextField } from "@/shared/ui";
import { saveDraft } from "../api/save-draft";
import { CouponManager } from "./coupon-manager";

/** T25: preço, parcelamento, cupons e envio para revisão (bloqueado sem módulo com aula). */
export function PricingForm({ draft }: { draft: CourseDraft }) {
  const router = useRouter();
  const [price, setPrice] = useState(((draft.priceCents ?? 0) / 100).toFixed(2).replace(".", ","));
  const [monthly, setMonthly] = useState(draft.monthlyPriceCents ? (draft.monthlyPriceCents / 100).toFixed(2).replace(".", ",") : "");
  const [free, setFree] = useState(draft.priceCents === 0);
  const [revision, setRevision] = useState(draft.revision);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const priceCents = free ? 0 : Math.round(Number(price.replace(/\./g, "").replace(",", ".")) * 100);
  const monthlyPriceCents = free || !monthly.trim() ? null : Math.round(Number(monthly.replace(/\./g, "").replace(",", ".")) * 100);
  const priceOk = free || (Number.isFinite(priceCents) && priceCents > 0 && priceCents <= 10_000_000
    && (monthlyPriceCents === null || (monthlyPriceCents >= 50 && monthlyPriceCents <= 10_000_000)));
  const withLessons = draft.modules.filter((m) => m.lessons.length > 0).length;
  const checks = [
    { label: `${withLessons} módulos com aulas`, ok: withLessons > 0 },
    { label: "Preço definido", ok: priceOk },
    { label: "Capa e descrição", ok: draft.description.length > 0 },
    ...(!env.useMocks ? [{ label: "Todas as aulas com conteúdo", ok: draft.modules.every((module) => module.lessons.every((lesson) => lesson.configured)) }] : []),
  ];
  const pendingChecks = checks.filter((check) => !check.ok);
  const ready = pendingChecks.length === 0;

  async function save(sendForReview: boolean) {
    setSending(true);
    setError(null);
    setSaved(false);
    try {
      const priced = env.useMocks ? undefined : await saveDraft(draft.id, "price", { revision, priceCents, monthlyPriceCents, installments: free ? 1 : draft.installments });
      if (priced) setRevision(priced.revision);
      setSaved(true);
      if (sendForReview) {
        await saveDraft(draft.id, "submit", { revision: priced?.revision ?? revision });
        router.push("/instrutor/cursos?enviado=1");
        router.refresh();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível salvar o preço.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
      <div className="flex flex-col gap-5">
        <Card className="flex flex-col gap-4 p-6 sm:p-7">
          <h2 className="font-display text-xl font-bold">Preço</h2>
          <div className={cn("grid gap-4", env.useMocks && "sm:grid-cols-2")}>
            <TextField label="Preço do curso" prefix="R$" inputMode="decimal" value={free ? "0,00" : price} disabled={free} onChange={(e) => setPrice(e.target.value)} />
            {env.useMocks && <SelectField label="Parcelamento" defaultValue={String(draft.installments)} disabled={free}>
              <option value="1">À vista</option>
              <option value="3">Até 3x sem juros</option>
              <option value="6">Até 6x sem juros</option>
              <option value="12">Até 12x (juros do aluno)</option>
            </SelectField>}
          </div>
          <Checkbox label="Curso gratuito" checked={free} onChange={(e) => setFree(e.target.checked)} />
          {!env.useMocks && <TextField label="Mensalidade opcional" prefix="R$" inputMode="decimal" value={free ? "" : monthly} disabled={free}
            hint="Deixe em branco para oferecer apenas a compra avulsa." onChange={(event) => setMonthly(event.target.value)} />}
          {!env.useMocks && <Button variant="secondary" className="self-start" disabled={!priceOk || sending} onClick={() => void save(false)}>Salvar preço</Button>}
          {!env.useMocks && saved && <Alert tone="success" title="Preço salvo." />}
        </Card>
        <Card className="p-6 sm:p-7">
          <CouponManager initial={draft.coupons} courseId={env.useMocks ? undefined : draft.id} />
        </Card>
      </div>
      <div className="flex flex-col gap-5">
        <Card className="flex flex-col gap-3 p-6">
          <h2 className="font-semibold">Pronto para enviar à revisão?</h2>
          <ul className="flex flex-col gap-2 text-[15px]">
            {checks.map((c) => (
              <li key={c.label} className={cn("flex items-center gap-3", !c.ok && "text-muted")}>
                <span aria-hidden="true" className={cn("size-3.5 rounded-full border-2", c.ok ? "border-success bg-success" : "border-line")} />
                {c.label}
              </li>
            ))}
          </ul>
          <Button
            block
            disabled={!ready || sending}
            onClick={() => void save(true)}
          >
            {sending ? "Enviando…" : "Enviar para revisão"}
          </Button>
        </Card>
        {error && <Alert tone="error" title={error} />}
        {!ready && (
          <Alert tone="warning" title="Publicação bloqueada.">
            <p>Antes de enviar à revisão, conclua os itens pendentes:</p>
            <ul className="my-2 list-disc pl-5">{pendingChecks.map(({ label }) => <li key={label}>{label}</li>)}</ul>
            <ButtonLink href={`/instrutor/cursos/${draft.id}/estrutura`} size="sm" variant="secondary">Voltar à estrutura</ButtonLink>
          </Alert>
        )}
      </div>
    </div>
  );
}
