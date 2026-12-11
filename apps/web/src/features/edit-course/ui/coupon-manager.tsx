"use client";

import type { CouponDto } from "@eduflow/contracts";
import { useState, type FormEvent } from "react";
import type { Coupon } from "@/entities/course-authoring";
import { cn } from "@/shared/lib";
import { http } from "@/shared/api";
import { Button, IconPlus, StatusPill, inputClass } from "@/shared/ui";

/** Tabela de cupons com criação inline (T25 e /instrutor/cupons). */
export function CouponManager({ initial, courseId }: { initial: Coupon[]; courseId?: string }) {
  const [coupons, setCoupons] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onAdd = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const code = String(data.get("code") ?? "").trim().toUpperCase();
    const pct = Number(data.get("pct"));
    if (!/^[A-Z0-9]{4,16}$/.test(code)) return setError("Use de 4 a 16 letras ou números, sem espaços.");
    if (!(pct >= 1 && pct <= 100)) return setError("O desconto vai de 1% a 100%.");
    if (coupons.some((c) => c.code === code)) return setError("Já existe um cupom com esse código.");
    const limit = Number(data.get("limit")) || undefined;
    const until = String(data.get("until") || "");
    setError(null);
    setBusy(true);
    try {
      const coupon = courseId ? await http<CouponDto>(`/instructor/courses/${courseId}/coupons`, {
        method: "POST", body: JSON.stringify({
          code, percent: pct, maxUses: limit,
          expiresAt: until ? new Date(`${until}T23:59:59-03:00`).toISOString() : undefined,
        }),
      }) : null;
      const validUntil = coupon?.expiresAt
        ? new Date(coupon.expiresAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
        : until || "Sem prazo";
      setCoupons((cs) => [{ code, discount: `${pct}%`, uses: `0/${limit ?? "∞"}`, validUntil, active: true }, ...cs]);
      setAdding(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível criar o cupom.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-xl font-bold">Cupons</h2>
        {!adding && (
          <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
            <IconPlus size={18} /> Novo cupom
          </Button>
        )}
      </div>
      {adding && (
        <form onSubmit={onAdd} className="grid gap-3 rounded-md border border-border bg-sunken p-4 sm:grid-cols-[1.4fr_1fr_1fr_1.2fr_auto]">
          {[
            { name: "code", label: "Código", placeholder: "EDITAL30" },
            { name: "pct", label: "Desconto (%)", placeholder: "30", type: "number" },
            { name: "limit", label: "Limite de usos", placeholder: "100", type: "number" },
            { name: "until", label: "Validade", placeholder: "31/12/2026", type: courseId ? "date" : "text" },
          ].map((f) => (
            <label key={f.name} className="flex flex-col gap-1 text-sm font-semibold">
              {f.label}
              <input name={f.name} type={f.type ?? "text"} placeholder={f.placeholder} className={cn(inputClass, "border-border-strong py-2 font-normal")} />
            </label>
          ))}
          <div className="flex items-end gap-2">
            <Button type="submit" size="sm" disabled={busy}>
              Criar
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Cancelar
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-error sm:col-span-5">
              {error}
            </p>
          )}
        </form>
      )}
      <div className="overflow-x-auto rounded-lg border border-border px-4">
        <table className="w-full min-w-[520px] text-left text-[15px]">
          <thead>
            <tr className="font-mono text-[11px] tracking-[0.1em] text-muted uppercase">
              <th className="border-b border-border py-3 font-semibold">Código</th>
              <th className="border-b border-border py-3 font-semibold">Desconto</th>
              <th className="border-b border-border py-3 text-right font-semibold">Usos</th>
              <th className="border-b border-border py-3 pl-4 font-semibold">Validade</th>
              <th className="border-b border-border py-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((c) => (
              <tr key={c.code} className="[&>td]:border-b [&>td]:border-border [&>td]:py-3 last:[&>td]:border-0">
                <td className="font-mono text-sm">{c.code}</td>
                <td>{c.discount}</td>
                <td className="text-right font-mono text-sm">{c.uses}</td>
                <td className="pl-4">{c.validUntil}</td>
                <td>
                  <StatusPill tone={c.active ? "success" : "neutral"}>{c.active ? "Ativo" : "Encerrado"}</StatusPill>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted">Um cupom de 100% libera a matrícula sem cobrança.</p>
    </div>
  );
}
