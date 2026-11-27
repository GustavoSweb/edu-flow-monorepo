"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CourseDraft } from "@/entities/course";
import { cn } from "@/shared/lib";
import { Alert, Button, Card, Checkbox, SelectField, TextField } from "@/shared/ui";
import { saveDraft } from "../api/save-draft";
import { CouponManager } from "./coupon-manager";

/** T25: preço, parcelamento, cupons e envio para revisão (bloqueado sem módulo com aula). */
export function PricingForm({ draft }: { draft: CourseDraft }) {
  const router = useRouter();
  const [price, setPrice] = useState((draft.priceCents / 100).toFixed(2).replace(".", ","));
  const [free, setFree] = useState(false);
  const [sending, setSending] = useState(false);
  const priceOk = free || Number(price.replace(/\./g, "").replace(",", ".")) > 0;
  const withLessons = draft.modules.filter((m) => m.lessons.length > 0).length;
  const checks = [
    { label: `${withLessons} módulos com aulas`, ok: withLessons > 0 },
    { label: "Preço definido", ok: priceOk },
    { label: "Capa e descrição", ok: draft.description.length > 0 },
  ];
  const ready = checks.every((c) => c.ok);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
      <div className="flex flex-col gap-5">
        <Card className="flex flex-col gap-4 p-6 sm:p-7">
          <h2 className="font-display text-xl font-bold">Preço</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Preço do curso" prefix="R$" inputMode="decimal" value={free ? "0,00" : price} disabled={free} onChange={(e) => setPrice(e.target.value)} />
            <SelectField label="Parcelamento" defaultValue={String(draft.installments)} disabled={free}>
              <option value="1">À vista</option>
              <option value="3">Até 3x sem juros</option>
              <option value="6">Até 6x sem juros</option>
              <option value="12">Até 12x (juros do aluno)</option>
            </SelectField>
          </div>
          <Checkbox label="Curso gratuito" checked={free} onChange={(e) => setFree(e.target.checked)} />
        </Card>
        <Card className="p-6 sm:p-7">
          <CouponManager initial={draft.coupons} />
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
            onClick={async () => {
              setSending(true);
              await saveDraft(draft.id, "submit", {});
              router.push("/instrutor/cursos?enviado=1");
            }}
          >
            {sending ? "Enviando…" : "Enviar para revisão"}
          </Button>
        </Card>
        {!ready && (
          <Alert tone="warning" title="Publicação bloqueada.">
            Para publicar, adicione pelo menos 1 módulo com 1 aula e defina o preço.
          </Alert>
        )}
      </div>
    </div>
  );
}
