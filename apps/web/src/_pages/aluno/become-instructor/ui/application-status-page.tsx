import type { Metadata } from "next";
import { getMyApplication } from "@/entities/instructor-application";
import { env } from "@/shared/config";
import { Alert, ButtonLink, Card, Container, PageHeader, Timeline } from "@/shared/ui";

export const metadata: Metadata = { title: "Sua solicitação · EduFlow" };

type Props = { searchParams: Promise<{ estado?: string }> };

/** T41: em análise (T41a) ou recusada com motivo (T41r). */
export async function ApplicationStatusPage({ searchParams }: Props) {
  const { estado } = await searchParams;
  const app = await getMyApplication(estado === "recusada" ? "rejected" : "review");
  if (!app) {
    return (
      <Container className="flex flex-col gap-6 py-10">
        <PageHeader title="Você ainda não enviou uma solicitação" />
        <ButtonLink href="/quero-ser-instrutor" className="self-start">Quero ser instrutor</ButtonLink>
      </Container>
    );
  }
  const rejected = app.status === "REJECTED";
  const approved = app.status === "APPROVED";
  const decided = approved || rejected;
  const canReapply = Boolean(app.retryAt && new Date(app.retryAt) <= new Date());

  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Solicitação de instrutor" title="Sua solicitação" />
      <Card className="flex max-w-[760px] flex-col gap-6 p-7">
        {rejected ? (
          <Alert tone="error" title="Sua solicitação não foi aprovada desta vez.">
            Motivo: {app.reason}. Você pode enviar uma nova solicitação a partir de {app.retryFrom}.
          </Alert>
        ) : approved ? (
          <Alert tone="success" title="Sua solicitação foi aprovada.">
            Seu perfil agora é de instrutor.
          </Alert>
        ) : (
          <Alert tone="info" title="Recebemos sua solicitação.">
            Nossa equipe analisa em até 5 dias úteis. Você recebe a resposta por e-mail.
          </Alert>
        )}
        <Timeline
          items={[
            { title: "Solicitação enviada", meta: `${app.sentAt} · ${app.sentTime}`, state: "done" },
            { title: "Em análise pela equipe", meta: decided ? (app.reviewedAt ?? "") : `previsão: ${app.dueLabel}`, state: decided ? "done" : "current" },
            rejected
              ? { title: "Recusada com motivo", meta: app.decidedAt ?? "", state: "error" }
              : approved
                ? { title: "Aprovada", meta: app.decidedAt ?? "", state: "done" }
                : { title: "Resposta", meta: "aprovação ou motivo da recusa", state: "todo" },
          ]}
        />
        <ButtonLink href={canReapply || (rejected && env.useMocks) ? "/quero-ser-instrutor" : env.useMocks ? "/meus-cursos" : "/minha-conta"} variant="secondary" className="self-start">
          {canReapply ? "Enviar nova solicitação" : env.useMocks ? (rejected ? "Ver critérios" : "Voltar para meus cursos") : "Voltar para minha conta"}
        </ButtonLink>
      </Card>
      {env.useMocks && (
        <p className="text-sm text-muted">
          Dados de exemplo: veja também o estado{" "}
          <a href={rejected ? "?" : "?estado=recusada"} className="text-link underline">
            {rejected ? "em análise" : "recusada"}
          </a>
          .
        </p>
      )}
    </Container>
  );
}
