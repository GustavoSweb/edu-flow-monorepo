"use client";

import type { NotificationInboxDto } from "@eduflow/contracts";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { NotificationDestination, notificationLabels, notificationStatusChanged } from "@/entities/notification";
import { http } from "@/shared/api";
import { env } from "@/shared/config";
import { cn } from "@/shared/lib";
import { IconBell } from "@/shared/ui";

export function NotificationLink() {
  const pathname = usePathname();
  const panelId = useId();
  const control = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [recent, setRecent] = useState<NotificationInboxDto["items"] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (env.useMocks) return;
    let request: AbortController | undefined;
    const refresh = async () => {
      if (document.hidden) return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const options = { cache: "no-store" as const, signal: controller.signal };
      try {
        if (open) {
          const result = await http<NotificationInboxDto>("/me/notifications", options);
          if (!controller.signal.aborted) {
            setRecent(result.items.slice(0, 5));
            setUnread(result.unread);
            setFailed(false);
          }
        } else {
          const result = await http<{ unread: number }>("/me/notifications/unread", options);
          if (!controller.signal.aborted) setUnread(result.unread);
        }
      } catch {
        if (open && !controller.signal.aborted) setFailed(true);
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 45_000);
    window.addEventListener(notificationStatusChanged, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.removeEventListener(notificationStatusChanged, refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname, open]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !control.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (env.useMocks) return null;
  const unreadLabel = unread === 1 ? "1 não lida" : `${unread} não lidas`;

  return (
    <div className="relative" ref={control}>
      <button ref={trigger} type="button" aria-expanded={open} aria-controls={panelId}
        aria-label={unread ? `Notificações, ${unreadLabel}` : "Notificações"}
        onClick={() => setOpen(!open)}
        className="relative grid size-10 cursor-pointer place-items-center rounded-full text-link hover:bg-action-soft aria-expanded:bg-action-soft">
        <IconBell size={22} aria-hidden="true" />
        {unread > 0 && <span aria-hidden="true" className="absolute top-0 right-0 min-w-4 rounded-full bg-action px-1 text-center text-[10px] leading-4 font-bold text-on-action">{unread > 99 ? "99+" : unread}</span>}
      </button>
      <section id={panelId} aria-label="Notificações recentes" hidden={!open}
        className="fixed inset-x-4 top-16 z-30 overflow-hidden rounded-xl border border-border bg-surface text-fg shadow-2 sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96">
        <div className="flex items-center justify-between gap-2 border-b border-border p-4">
          <h2 className="font-display text-lg font-bold">Notificações recentes</h2>
          {unread > 0 && <span className="text-xs text-muted">{unreadLabel}</span>}
        </div>
        {failed ? <p role="status" className="p-4 text-sm text-muted">Não foi possível carregar a prévia. Abra a lista completa para tentar novamente.</p>
          : recent === null ? <p role="status" className="p-4 text-sm text-muted">Carregando notificações…</p>
          : recent.length === 0 ? <p className="p-4 text-sm text-muted">Você ainda não tem notificações.</p>
          : <ul className="max-h-[min(55vh,24rem)] overflow-y-auto">{recent.map((item) => (
            <li key={item.id} className="border-b border-border last:border-b-0">
              <NotificationDestination item={item} onOpen={() => setOpen(false)}
                className={cn("block px-4 py-3 text-fg no-underline hover:bg-sunken", !item.readAt && "bg-action-soft/45")}>
                <span className="block text-xs text-muted">{notificationLabels[item.kind].category}{!item.readAt && " · Não lida"}</span>
                <span className="block text-sm font-semibold">{item.title}</span>
                <span className="line-clamp-2 text-xs text-muted">{item.message}</span>
              </NotificationDestination>
            </li>
          ))}</ul>}
        <Link href="/notificacoes" onClick={() => setOpen(false)}
          className="block border-t border-border px-4 py-3 text-center text-sm font-semibold text-link no-underline hover:bg-sunken">
          Ver todas as notificações
        </Link>
      </section>
    </div>
  );
}
