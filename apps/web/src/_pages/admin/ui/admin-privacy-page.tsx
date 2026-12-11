import { PrivacyStateSchema, type PrivacyRetentionTaskDto, type PrivacyReviewDto, type PrivacyState } from "@eduflow/contracts";
import { authenticatedHttp } from "@/shared/server-api";
import { env } from "@/shared/config";
import { Card, ChipLink, Container, PageHeader } from "@/shared/ui";
import { ReviewPrivacyRequest } from "./review-privacy-request";
import { ReviewRetentionTask } from "./review-retention-task";

const labels: Record<PrivacyState, string> = { REQUESTED: "Recebidas", IN_REVIEW: "Em análise", ERASING: "Executando", COMPLETED: "Concluídas", DENIED: "Recusadas", CANCELED: "Canceladas" };

export async function AdminPrivacyPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const retention = status === "RETENTION";
  const state = PrivacyStateSchema.safeParse(status).data ?? "REQUESTED";
  const rows = env.useMocks || retention ? [] : await authenticatedHttp<PrivacyReviewDto[]>(`/admin/privacy?status=${state}`);
  const tasks = env.useMocks || !retention ? [] : await authenticatedHttp<PrivacyRetentionTaskDto[]>("/admin/privacy/retention");
  const successors = state === "IN_REVIEW" && rows.length
    ? await authenticatedHttp<{ id: string; name: string; email: string }[]>("/admin/privacy/successors") : [];
  return <Container className="grid gap-5 py-10">
    <PageHeader title="Solicitações de privacidade" />
    <nav className="flex flex-wrap gap-2" aria-label="Situação da solicitação">
      {Object.entries(labels).map(([key, label]) => <ChipLink key={key} href={`?status=${key}`} active={!retention && state === key}>{label}</ChipLink>)}
      <ChipLink href="?status=RETENTION" active={retention}>Retenção e descarte</ChipLink>
    </nav>
    {!retention && rows.length === 0 && <p>Nenhuma solicitação neste filtro.</p>}
    {retention && tasks.length === 0 && <p>Nenhuma verificação pendente.</p>}
    {tasks.map((task) => <Card key={task.id} className="grid gap-2 p-5">
      <h2 className="font-semibold">{{ BACKUP: "Backups", SMTP: "E-mail transacional", STRIPE: "Stripe" }[task.target]}</h2>
      <p className="break-all text-sm">Protocolo {task.requestId}</p>
      <p>Verificar a partir de {new Date(task.dueAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
      {task.references.length > 0 && <p className="break-all">{task.references.join(" · ")}</p>}
      {task.evidence && <p className="break-all">Evidência anterior {task.evidence}</p>}
      {Date.parse(task.dueAt) <= Date.now() && <ReviewRetentionTask id={task.id} />}
    </Card>)}
    {rows.map((row) => <Card key={row.id} className="grid gap-2 p-5">
      <h2 className="font-semibold">{row.account?.name ?? "Conta desvinculada"}</h2>
      {row.account && row.status !== "ERASING" && <p>{row.account.email}</p>}
      <p className="break-all text-sm">Protocolo {row.id} · {new Date(row.requestedAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
      {row.note && <p className="whitespace-pre-wrap">{row.note}</p>}
      {(row.status === "REQUESTED" || row.status === "IN_REVIEW") && <ReviewPrivacyRequest id={row.id} initial={row.status}
        successors={successors.filter(({ id }) => id !== row.account?.id)} />}
    </Card>)}
  </Container>;
}
