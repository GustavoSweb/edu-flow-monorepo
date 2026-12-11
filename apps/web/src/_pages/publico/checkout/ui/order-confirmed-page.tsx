import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBuyerOrder } from "@/entities/checkout-order";
import { getCourseBySlug } from "@/entities/course";
import { requireSession } from "@/entities/session";
import { OrderStatus } from "@/features/checkout-payment";
import { env } from "@/shared/config";
import { formatPrice } from "@/shared/lib";
import { ButtonLink, Card, Container, IconCheck, KeyValues, ResultIcon, Stepper } from "@/shared/ui";
import { CheckoutHeader } from "./checkout-header";

export const metadata: Metadata = { title: "Matrícula confirmada · EduFlow" };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ pedido?: string; metodo?: string; valor?: string }> };

/** T11: matrícula confirmada. Acesso por 12 meses a partir de hoje. */
export async function OrderConfirmedPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  if (!env.useMocks) {
    const order = sp.pedido ? await getBuyerOrder(sp.pedido) : null;
    if (!order || order.courseSlug !== slug) notFound();
    return (
      <>
        <CheckoutHeader />
        <main id="conteudo">
          <Container className="flex max-w-2xl flex-col gap-6 py-8">
            <Stepper steps={["Conta", "Pagamento", "Confirmação"]} current={2} />
            <Card className="p-6"><OrderStatus initial={order} /></Card>
          </Container>
        </main>
      </>
    );
  }
  const [course, user] = await Promise.all([getCourseBySlug(slug), requireSession()]);
  if (!course) notFound();

  const amount = Number(sp.valor ?? course.priceCents);
  const until = new Date();
  until.setFullYear(until.getFullYear() + 1);
  const accessUntil = until.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });

  return (
    <>
      <CheckoutHeader />
      <main id="conteudo">
        <Container className="flex flex-col gap-10 py-8">
          <Stepper steps={["Conta", "Pagamento", "Confirmação"]} current={2} />
          <div className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-5 text-center">
            <ResultIcon>
              <IconCheck size={40} />
            </ResultIcon>
            <h1 className="font-display text-4xl font-bold">Tudo certo. O curso já está em Meus cursos.</h1>
            <p className="text-lg text-muted">
              Pagamento confirmado. Enviamos o recibo para <strong className="text-fg">{user.email}</strong>.
            </p>
            <Card className="w-full p-6 text-left">
              <KeyValues
                rows={[
                  ["Pedido", `#${sp.pedido ?? "EF-10428"}`],
                  ["Curso", course.title],
                  ["Pagamento", `${sp.metodo === "card" ? "Cartão" : "Pix"} · ${formatPrice(amount)}`],
                  ["Acesso até", accessUntil],
                ]}
              />
            </Card>
            <div className="flex flex-wrap justify-center gap-3">
              <ButtonLink href="/meus-cursos" size="lg">
                Começar agora
              </ButtonLink>
              <ButtonLink href="/pedidos" variant="secondary" size="lg">
                Ver recibo
              </ButtonLink>
            </div>
          </div>
        </Container>
      </main>
    </>
  );
}
