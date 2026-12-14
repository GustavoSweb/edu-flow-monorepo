import type { NotificationInboxDto, NotificationKind } from "@eduflow/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NotificationDestination, notificationLabels } from "@/entities/notification";
import { ApiRequestError } from "@/shared/api";
import { env } from "@/shared/config";
import { cn } from "@/shared/lib";
import { authenticatedHttp } from "@/shared/server-api";
import { ButtonLink, Container, IconBell, IconBook, IconCart, IconCertificate, IconCheck, IconUsers, PageHeader } from "@/shared/ui";
import { NotificationReadButton } from "./notification-read-button";

export const metadata: Metadata = { title: "Notificações · EduFlow" };

const icons: Record<NotificationKind, typeof IconBell> = {
  PURCHASE_CONFIRMED: IconCart, ENROLLMENT_GRANTED: IconBook,
  INSTRUCTOR_APPROVED: IconUsers, INSTRUCTOR_REJECTED: IconUsers,
  COURSE_APPROVED: IconBook, COURSE_CHANGES_REQUESTED: IconBook,
  REFUND_REQUESTED: IconCart, REFUND_CONFIRMED: IconCart, REFUND_REJECTED: IconCart, REFUND_FAILED: IconCart,
  CERTIFICATE_ISSUED: IconCertificate,
};

const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Sao_Paulo" });

function queryString(onlyUnread: boolean, cursor?: string) {
  const query = new URLSearchParams();
  if (onlyUnread) query.set("status", "unread");
  if (cursor) query.set("cursor", cursor);
  return query.size ? `?${query}` : "";
}

async function load(query: string): Promise<NotificationInboxDto> {
  if (env.useMocks) return { items: [], unread: 0, nextCursor: null };
  try {
    return await authenticatedHttp<NotificationInboxDto>(`/me/notifications${query}`);
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status)) notFound();
    throw error;
  }
}

export async function NotificationsPage({ searchParams }: { searchParams: Promise<{ cursor?: string; status?: string }> }) {
  const { cursor, status } = await searchParams;
  const onlyUnread = status === "unread";
  const inbox = await load(queryString(onlyUnread, cursor));

  return (
    <Container className="grid max-w-4xl gap-6 py-8 sm:py-12">
      <PageHeader title="Notificações" subtitle="Acompanhe as novidades da sua conta."
        actions={inbox.unread > 0 ? <NotificationReadButton /> : undefined} />
      <nav aria-label="Filtrar notificações" className="flex gap-2 border-b border-border">
        {[{ label: "Todas", unread: false }, { label: "Não lidas", unread: true }].map((filter) => {
          const active = filter.unread === onlyUnread;
          return <Link key={filter.label} href={`/notificacoes${queryString(filter.unread)}`}
            aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold no-underline", active ? "border-action text-fg" : "border-transparent text-muted hover:text-fg")}>
            {filter.label}
            {filter.unread && <span className="rounded-full bg-action-soft px-2 py-0.5 text-xs text-link">{inbox.unread}</span>}
          </Link>;
        })}
      </nav>

      {inbox.items.length === 0 ? (
        <div className="grid justify-items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center">
          {onlyUnread ? <IconCheck size={32} className="text-link" /> : <IconBell size={32} className="text-link" />}
          <h2 className="font-display text-xl font-bold">{onlyUnread ? (inbox.unread ? "Nenhuma não lida nesta página" : "Tudo em dia") : "Nenhuma notificação por enquanto"}</h2>
          {!onlyUnread && <p className="text-sm text-muted">As atualizações da sua conta aparecerão aqui.</p>}
          {onlyUnread && <ButtonLink href="/notificacoes" variant="secondary" size="sm">Ver todas as notificações</ButtonLink>}
        </div>
      ) : (
        <ul className="overflow-hidden rounded-xl border border-border bg-surface">
          {inbox.items.map((item) => {
            const Icon = icons[item.kind];
            const { category, action } = notificationLabels[item.kind];
            const unread = !item.readAt;
            return (
              <li key={item.id} className={cn("grid grid-cols-[auto_minmax(0,1fr)] gap-3 border-b border-border p-4 last:border-b-0 sm:gap-4 sm:p-5", unread && "bg-action-soft/45")}>
                <span className="grid size-10 place-items-center rounded-lg bg-action-soft text-link"><Icon size={20} aria-hidden="true" /></span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span className="font-medium">{category}</span>
                    <time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time>
                    {unread && <span className="flex items-center gap-1 font-semibold text-link"><span className="size-1.5 rounded-full bg-action" />Não lida</span>}
                  </div>
                  <h2 className="mt-1 font-semibold">{item.title}</h2>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted">{item.message}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                    <NotificationDestination item={item} className="rounded-sm text-sm font-semibold text-link underline-offset-4 hover:underline">{action}</NotificationDestination>
                    {unread && <NotificationReadButton id={item.id} />}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {(cursor || inbox.nextCursor) && <nav className="flex flex-wrap gap-2" aria-label="Páginas das notificações">
        {cursor && <ButtonLink variant="secondary" href={`/notificacoes${queryString(onlyUnread)}`}>Mais recentes</ButtonLink>}
        {inbox.nextCursor && <ButtonLink variant="secondary" href={`/notificacoes${queryString(onlyUnread, inbox.nextCursor)}`}>Mais antigas</ButtonLink>}
      </nav>}
    </Container>
  );
}
