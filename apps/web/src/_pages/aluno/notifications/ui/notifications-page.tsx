import type { NotificationInboxDto } from "@eduflow/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotificationReadButton } from "./notification-read-button";
import { ApiRequestError } from "@/shared/api";
import { env } from "@/shared/config";
import { authenticatedHttp } from "@/shared/server-api";
import { ButtonLink, Card, Container, PageHeader } from "@/shared/ui";

export const metadata: Metadata = { title: "Notificações · EduFlow" };

async function load(cursor?: string): Promise<NotificationInboxDto> {
  if (env.useMocks) return { items: [], unread: 0, nextCursor: null };
  try {
    return await authenticatedHttp<NotificationInboxDto>(`/me/notifications${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status)) notFound();
    throw error;
  }
}

const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export async function NotificationsPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const { cursor } = await searchParams;
  const inbox = await load(cursor);
  return <Container className="grid max-w-3xl gap-5 py-10">
    <PageHeader title="Notificações" subtitle={inbox.unread === 0 ? undefined : `${inbox.unread} ${inbox.unread === 1 ? "não lida" : "não lidas"}`}
      actions={inbox.unread ? <NotificationReadButton /> : undefined} />
    {inbox.items.length === 0 ? <p>Você ainda não tem notificações.</p> :
      <ul className="grid gap-3">{inbox.items.map((item) => <li key={item.id}>
        <Card className="grid gap-2 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{item.title}</h2>
            {!item.readAt && <span className="rounded-full bg-action-soft px-2 py-1 text-xs font-semibold">Não lida</span>}
          </div>
          <p className="whitespace-pre-wrap">{item.message}</p>
          <time dateTime={item.createdAt} className="text-sm text-muted">{date.format(new Date(item.createdAt))}</time>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={item.href} size="sm" variant="secondary">Ver detalhes</ButtonLink>
            {!item.readAt && <NotificationReadButton id={item.id} />}
          </div>
        </Card>
      </li>)}</ul>}
    <nav className="flex flex-wrap gap-2" aria-label="Páginas das notificações">
      {cursor && <ButtonLink variant="secondary" href="/notificacoes">Mais recentes</ButtonLink>}
      {inbox.nextCursor && <ButtonLink variant="secondary" href={`/notificacoes?cursor=${inbox.nextCursor}`}>Mais antigas</ButtonLink>}
    </nav>
  </Container>;
}
