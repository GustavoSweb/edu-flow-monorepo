"use client";

import type { OrderCheckoutDto, OrderDto, QuoteDto } from "@eduflow/contracts";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { ApiRequestError, http } from "@/shared/api";
import { formatPrice } from "@/shared/lib";
import { Alert, Button, ButtonLink, KeyValues, TextField } from "@/shared/ui";

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
const stripePromise = publishableKey ? loadStripe(publishableKey) : null;

function confirmation(order: OrderDto) {
  return `/checkout/${encodeURIComponent(order.courseSlug)}/confirmado?pedido=${encodeURIComponent(order.id)}`;
}

function StripePaymentForm({ order }: { order: OrderDto }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stripe || !elements || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: failure } = await stripe.confirmPayment({
        elements, redirect: "if_required", confirmParams: { return_url: new URL(confirmation(order), window.location.origin).href },
      });
      if (failure) setError(failure.message ?? "Não foi possível confirmar o pagamento.");
      else router.push(confirmation(order));
    } catch {
      setError("Não foi possível confirmar. Consulte Meus pedidos antes de tentar novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={pay} className="flex flex-col gap-4">
      <PaymentElement />
      {error && <Alert tone="error" title={error} />}
      <Button type="submit" disabled={!stripe || !elements || busy}>
        {busy ? "Confirmando…" : order.method === "PIX" ? "Gerar Pix" : `Pagar ${formatPrice(order.totalCents)}`}
      </Button>
    </form>
  );
}

export function StripeCheckout({ slug, title, initialQuote, initialError, pendingOrder }: {
  slug: string; title: string; initialQuote: QuoteDto; initialError?: string; pendingOrder?: OrderDto;
}) {
  const router = useRouter();
  const [quote, setQuote] = useState(initialQuote);
  const [coupon, setCoupon] = useState(initialQuote.coupon ?? "");
  const [method, setMethod] = useState<"PIX" | "CARD">("PIX");
  const [payment, setPayment] = useState<OrderCheckoutDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const attempt = useRef<{ fingerprint: string; id: string } | null>(null);

  async function applyCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const result = await http<QuoteDto>("/cart/coupon", {
        method: "POST", body: JSON.stringify({ slug, coupon: coupon.trim() || undefined }),
      });
      setQuote(result);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível aplicar o cupom.");
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const purchase = { slug, coupon: quote.coupon ?? undefined, method: quote.totalCents === 0 ? "FREE" : method };
      const fingerprint = JSON.stringify(purchase);
      if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, id: crypto.randomUUID() };
      const result = pendingOrder
        ? await http<OrderCheckoutDto>(`/orders/${pendingOrder.id}/payment`, { method: "POST" })
        : await http<OrderCheckoutDto>("/orders", {
          method: "POST", headers: { "Idempotency-Key": attempt.current.id }, body: JSON.stringify(purchase),
        });
      if (!result.clientSecret) router.push(confirmation(result.order));
      else setPayment(result);
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === "PAYMENT_REJECTED") attempt.current = null;
      setError(error instanceof Error ? error.message : "Não foi possível iniciar o pedido.");
    } finally {
      setBusy(false);
    }
  }

  const currentOrder = payment?.order ?? pendingOrder;
  const price = currentOrder ?? quote;
  const canPay = price.totalCents === 0 || (initialQuote.paymentsEnabled && Boolean(stripePromise));

  return (
    <section className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-bold">{title}</h1>
      <KeyValues rows={[
        ["Preço", formatPrice(price.originalCents)],
        ...(price.discountCents ? [[quote.coupon ? `Cupom ${quote.coupon}` : "Desconto", `−${formatPrice(price.discountCents)}`] as [string, string]] : []),
        ["Total", formatPrice(price.totalCents)],
      ]} />
      {!currentOrder && (
        <form onSubmit={applyCoupon} className="flex items-end gap-3">
          <TextField label="Cupom" value={coupon} onChange={(event) => setCoupon(event.target.value)} maxLength={16} disabled={busy} />
          <Button variant="secondary" type="submit" disabled={busy}>Aplicar</Button>
        </form>
      )}
      {!payment && !pendingOrder && quote.totalCents > 0 && canPay && (
        <fieldset className="flex gap-4">
          <legend className="mb-2 font-semibold">Forma de pagamento</legend>
          <label className="flex items-center gap-2"><input type="radio" checked={method === "PIX"} onChange={() => setMethod("PIX")} disabled={busy} /> Pix</label>
          <label className="flex items-center gap-2"><input type="radio" checked={method === "CARD"} onChange={() => setMethod("CARD")} disabled={busy} /> Cartão</label>
        </fieldset>
      )}
      {error && <Alert tone="error" title={error} />}
      {!canPay && <Alert tone="warning" title="Pagamento online indisponível." />}
      {payment?.clientSecret && stripePromise ? (
        <Elements key={payment.order.id} stripe={stripePromise} options={{ clientSecret: payment.clientSecret, locale: "pt-BR" }}>
          <StripePaymentForm order={payment.order} />
        </Elements>
      ) : (
        <Button onClick={() => void start()} disabled={busy || !canPay}>
          {busy ? "Aguarde…" : price.totalCents === 0 ? "Fazer matrícula gratuita" : pendingOrder ? "Retomar pagamento" : "Continuar para pagamento"}
        </Button>
      )}
      <ButtonLink href="/pedidos" variant="secondary" className="self-start">Meus pedidos</ButtonLink>
    </section>
  );
}
