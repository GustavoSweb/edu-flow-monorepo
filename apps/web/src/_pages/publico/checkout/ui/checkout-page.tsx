import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCouponPercent, getCourseBySlug } from "@/entities/course";
import { CheckoutPayment } from "@/features/checkout-payment";
import { formatPrice } from "@/shared/lib";
import { Alert, Card, Container, Stepper } from "@/shared/ui";
import { CheckoutHeader } from "./checkout-header";

export const metadata: Metadata = { title: "Pagamento · EduFlow" };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ cupom?: string }> };

/** T08 (Pix), T09 (cartão) e T09e (recusado): o método é escolhido na própria tela. */
export async function CheckoutPage({ params, searchParams }: Props) {
  const [{ slug }, { cupom }] = await Promise.all([params, searchParams]);
  const course = await getCourseBySlug(slug);
  if (!course) notFound();

  const pct = cupom ? await getCouponPercent(cupom) : null;
  const discount = pct ? Math.round((course.priceCents * pct) / 100) : 0;
  const total = course.priceCents - discount;

  return (
    <>
      <CheckoutHeader />
      <main id="conteudo">
        <Container className="flex flex-col gap-8 py-8">
          <Stepper steps={["Conta", "Pagamento", "Confirmação"]} current={1} />
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
            <Card className="p-6 sm:p-8">
              <CheckoutPayment courseSlug={course.slug} totalCents={total} coupon={pct ? cupom?.toUpperCase() : undefined} />
            </Card>
            <Card className="flex flex-col gap-5 p-6">
              <div className="flex gap-4">
                <span className="grid size-16 shrink-0 place-items-center rounded-md bg-petroleo-800 font-mono text-[10px] font-bold tracking-[0.08em] text-white uppercase">
                  {course.examBoard}
                </span>
                <div>
                  <p className="font-semibold leading-tight">{course.title}</p>
                  <p className="mt-1 text-xs text-muted">
                    {course.modulesCount} módulos · {course.lessonsCount} aulas · {course.questionsCount} questões
                  </p>
                </div>
              </div>
              <dl className="flex flex-col gap-2 border-y border-border py-4 text-[15px]">
                <div className="flex justify-between">
                  <dt className="text-muted">Preço</dt>
                  <dd>{formatPrice(course.priceCents)}</dd>
                </div>
                {pct && (
                  <div className="flex justify-between font-semibold text-success">
                    <dt>Cupom {cupom?.toUpperCase()}</dt>
                    <dd>−{formatPrice(discount)}</dd>
                  </div>
                )}
              </dl>
              <div className="flex items-baseline justify-between">
                <span className="text-muted">Total</span>
                <span className="font-display text-3xl font-bold tabular-nums">{formatPrice(total)}</span>
              </div>
              {pct ? <Alert tone="success" title={`Cupom aplicado: −${formatPrice(discount)}.`} /> : cupom ? <Alert tone="error" title="Cupom inválido ou expirado." /> : null}
              <ul className="flex flex-col gap-2 text-sm text-muted">
                {["Acesso por 12 meses", "Questões com explicação e sandbox", "Certificado ao concluir 100%", "Reembolso em até 7 dias"].map((t) => (
                  <li key={t} className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-action" />
                    {t}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </Container>
      </main>
    </>
  );
}
