"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import type { NotificationDto } from "@eduflow/contracts";
import { http } from "@/shared/api";
import { notificationStatusChanged } from "../model/notification";

export function NotificationDestination({ item, className, children, onOpen }: {
  item: Pick<NotificationDto, "id" | "href" | "readAt">;
  className?: string;
  children: ReactNode;
  onOpen?: () => void;
}) {
  const router = useRouter();
  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    onOpen?.();
    if (!item.readAt) {
      void http(`/me/notifications/${item.id}/read`, { method: "PATCH", keepalive: true })
        .then(() => {
          window.dispatchEvent(new Event(notificationStatusChanged));
          router.refresh();
        })
        .catch(() => undefined);
    }
  }

  return <Link href={item.href} className={className} onClick={open}>{children}</Link>;
}
