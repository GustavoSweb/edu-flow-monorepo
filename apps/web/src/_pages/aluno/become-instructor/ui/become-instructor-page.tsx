import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMyApplication } from "@/entities/instructor-application";
import { ApplyInstructorForm } from "@/features/apply-instructor";
import { env } from "@/shared/config";
import { Card, Container, PageHeader } from "@/shared/ui";

export const metadata: Metadata = { title: "Quero ser instrutor · EduFlow" };

const CRITERIA = [
  { title: "Experiência comprovável na área", meta: "aprovação, docência ou formação" },
  { title: "Qualidade da aula de amostra", meta: "áudio, imagem e didática" },
  { title: "Aceite dos termos", meta: "comissão e repasse após 8 dias" },
];

/** T40. */
export async function BecomeInstructorPage() {
  if (!env.useMocks) {
    const application = await getMyApplication();
    if (application && (application.status !== "REJECTED" || (application.retryAt && new Date(application.retryAt) > new Date()))) {
      redirect("/quero-ser-instrutor/status");
    }
  }
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Para instrutores" title="Quero ser instrutor" subtitle="Conte sua experiência. Nossa equipe analisa cada pedido em até 5 dias úteis." />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
        <Card className="p-6 sm:p-8">
          <ApplyInstructorForm />
        </Card>
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-4 p-6">
            <h2 className="font-semibold">O que avaliamos</h2>
            <ul className="flex flex-col gap-3">
              {CRITERIA.map((c) => (
                <li key={c.title} className="flex gap-3">
                  <span aria-hidden="true" className="mt-1 size-3.5 shrink-0 rounded-full bg-action" />
                  <span>
                    <span className="block text-[15px] font-semibold">{c.title}</span>
                    <span className="block text-sm text-muted">{c.meta}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <div className="rounded-lg bg-sunken p-6">
            <h2 className="font-semibold">Comissão da plataforma</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              20% de cada venda + taxa do meio de pagamento. O repasse sai 8 dias após a venda, depois do prazo de reembolso.
            </p>
          </div>
        </div>
      </div>
    </Container>
  );
}
