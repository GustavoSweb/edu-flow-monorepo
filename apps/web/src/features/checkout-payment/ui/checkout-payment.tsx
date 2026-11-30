"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { cn, formatPrice } from "@/shared/lib";
import { Alert, Button, SelectField, TextField } from "@/shared/ui";
import { PixQr } from "./pix-qr";

type Method = "pix" | "card";

/** Cartão de teste da Stripe que sempre é recusado (generic_decline). */
const DECLINED_CARD = "4000000000000002";

const money = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

function useCountdown(seconds: number) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
}

async function payWithCard(input: { courseSlug: string; number: string; coupon?: string; installments: number }) {
  if (env.useMocks) {
    await delay(900);
    if (input.number.replace(/\s/g, "") === DECLINED_CARD) throw new Error("declined");
    return { orderId: "EF-10429" };
  }
  // Na API real o cartão é tokenizado pelo Payment Element da Stripe; o número nunca passa pelo nosso servidor.
  return http<{ orderId: string }>("/checkout/card", { method: "POST", body: JSON.stringify(input) });
}

export function CheckoutPayment({ courseSlug, totalCents, coupon }: { courseSlug: string; totalCents: number; coupon?: string }) {
  const router = useRouter();
  const [method, setMethod] = useState<Method>("pix");
  const [status, setStatus] = useState<"idle" | "paying" | "declined">("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const timer = useCountdown(29 * 60 + 39);
  const pixCode = `00020126580014br.gov.bcb.pix0136eduflow-demo-0000-ilustrativo5204000053039865406${(totalCents / 100).toFixed(2)}`;
  const confirmed = (orderId: string, m: Method) => `/checkout/${courseSlug}/confirmado?pedido=${orderId}&metodo=${m}&valor=${totalCents}`;

  const onCard = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const next: Record<string, string> = {};
    if ((data.number ?? "").replace(/\s/g, "").length < 13) next.number = "Informe o número do cartão.";
    if ((data.name ?? "").trim().length < 3) next.name = "Informe o nome como está no cartão.";
    if (!/^\d{2}\/\d{2}$/.test(data.expiry ?? "")) next.expiry = "Use o formato MM/AA.";
    if (!/^\d{3,4}$/.test(data.cvv ?? "")) next.cvv = "CVV inválido.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setStatus("paying");
    try {
      const { orderId } = await payWithCard({ courseSlug, number: data.number ?? "", coupon, installments: Number(data.installments ?? 1) });
      router.push(confirmed(orderId, "card"));
    } catch {
      setStatus("declined");
      setErrors({ number: "Cartão recusado pela operadora." });
    }
  };

  const options: { id: Method; title: string; hint: string }[] = [
    { id: "pix", title: "Pix", hint: "Acesso liberado na hora" },
    { id: "card", title: "Cartão de crédito", hint: "Até 12x" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-bold">Como você quer pagar?</h1>
      <div role="radiogroup" aria-label="Forma de pagamento" className="grid gap-3 sm:grid-cols-2">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={method === o.id}
            onClick={() => {
              setMethod(o.id);
              setStatus("idle");
              setErrors({});
            }}
            className={cn(
              "flex items-center gap-3 rounded-md border bg-surface p-4 text-left transition-colors",
              method === o.id ? "border-action bg-action-soft/40 ring-1 ring-action" : "border-border-strong hover:border-muted",
            )}
          >
            <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", method === o.id ? "border-action" : "border-line")}>
              {method === o.id && <span className="size-2.5 rounded-full bg-action" />}
            </span>
            <span>
              <span className="block font-semibold">{o.title}</span>
              <span className="block text-xs text-muted">{o.hint}</span>
            </span>
          </button>
        ))}
      </div>

      {method === "pix" ? (
        <div className="flex flex-col gap-6">
          <div className="grid items-start gap-6 sm:grid-cols-[200px_1fr]">
            <PixQr />
            <div className="flex flex-col gap-4">
              <p className="w-fit rounded-full bg-warning-soft px-3 py-1.5 font-mono text-sm font-semibold text-warning" aria-live="off">
                ● Expira em {timer}
              </p>
              <ol className="flex flex-col gap-3 text-[15px]">
                {[
                  <>Abra o app do seu banco e escolha <strong>Pagar com Pix</strong>.</>,
                  <>Aponte a câmera para o QR Code ou cole o código abaixo.</>,
                  <>Confirme o pagamento. O curso aparece em <strong>Meus cursos</strong> em até 1 minuto.</>,
                ].map((t, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-action font-mono text-xs font-semibold text-action">{i + 1}</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">Pix copia e cola</span>
            <div className="flex gap-2">
              <code className="min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 py-2 font-mono text-xs break-all text-muted">{pixCode}</code>
              <Button
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard?.writeText(pixCode);
                  setCopied(true);
                }}
              >
                {copied ? "Copiado" : "Copiar"}
              </Button>
            </div>
          </div>
          {env.useMocks && (
            <div className="rounded-md border border-dashed border-border-strong p-4 text-sm text-muted">
              <p>No ambiente real, a Stripe avisa a API por webhook quando o Pix é pago e a matrícula é liberada.</p>
              <Button size="sm" className="mt-3" onClick={() => router.push(confirmed("EF-10428", "pix"))}>
                Simular Pix pago
              </Button>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={onCard} noValidate className="flex flex-col gap-5">
          {status === "declined" && (
            <Alert tone="error" title="Pagamento não aprovado.">
              A operadora recusou a transação. Tente outro cartão ou pague com Pix — o acesso é liberado na hora.
            </Alert>
          )}
          <TextField
            label="Número do cartão"
            name="number"
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="0000 0000 0000 0000"
            error={errors.number}
            hint={env.useMocks ? `Exemplo: 4242 4242 4242 4242 aprova; ${DECLINED_CARD.replace(/(\d{4})/g, "$1 ").trim()} é recusado.` : undefined}
          />
          <TextField label="Nome impresso no cartão" name="name" autoComplete="cc-name" error={errors.name} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Validade" name="expiry" autoComplete="cc-exp" placeholder="MM/AA" error={errors.expiry} />
            <TextField label="CVV" name="cvv" inputMode="numeric" autoComplete="cc-csc" placeholder="123" error={errors.cvv} />
          </div>
          <SelectField label="Parcelas" name="installments" defaultValue="3">
            {[1, 2, 3, 6, 12].map((n) => (
              <option key={n} value={n}>
                {n}x de {money(Math.round(totalCents / n))} {n <= 3 ? "sem juros" : ""}
              </option>
            ))}
          </SelectField>
          {status === "declined" ? (
            <div className="flex flex-wrap gap-3">
              <Button type="submit">Tentar de novo</Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setMethod("pix");
                  setStatus("idle");
                  setErrors({});
                }}
              >
                Pagar com Pix
              </Button>
            </div>
          ) : (
            <Button type="submit" size="lg" block disabled={status === "paying"}>
              {status === "paying" ? "Processando…" : `Pagar ${formatPrice(totalCents)}`}
            </Button>
          )}
        </form>
      )}
    </div>
  );
}
