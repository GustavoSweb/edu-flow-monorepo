"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { notificationStatusChanged } from "@/entities/notification";
import { http } from "@/shared/api";
import { env } from "@/shared/config";
import { IconBell } from "@/shared/ui";

export function NotificationLink() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (env.useMocks) return;
    let request: AbortController | undefined;
    const refresh = () => {
      if (document.hidden) return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      void http<{ unread: number }>("/me/notifications/unread", { cache: "no-store", signal: controller.signal })
        .then((result) => { if (!controller.signal.aborted) setUnread(result.unread); }).catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, 45_000);
    window.addEventListener(notificationStatusChanged, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.removeEventListener(notificationStatusChanged, refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname]);

  if (env.useMocks) return null;
  return <Link href="/notificacoes" aria-current={pathname === "/notificacoes" ? "page" : undefined}
    aria-label={unread > 0 ? `Notificações, ${unread} ${unread === 1 ? "não lida" : "não lidas"}` : "Notificações"}
    className="flex items-center gap-1 rounded-md px-1 py-2 text-sm font-semibold text-link no-underline hover:underline">
    <IconBell size={20} />
    <span className="sr-only sm:not-sr-only">Notificações</span>
    {unread > 0 && <span aria-hidden="true" className="rounded-full bg-action px-1.5 text-xs text-on-action">{unread > 99 ? "99+" : unread}</span>}
  </Link>;
}
