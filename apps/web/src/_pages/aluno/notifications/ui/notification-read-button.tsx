"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { notificationStatusChanged } from "@/entities/notification";
import { http } from "@/shared/api";
import { Button } from "@/shared/ui";

export function NotificationReadButton({ id }: { id?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function mark() {
    setBusy(true);
    setError("");
    try {
      await http(id ? `/me/notifications/${id}/read` : "/me/notifications/read-all", { method: "PATCH" });
      window.dispatchEvent(new Event(notificationStatusChanged));
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível marcar a notificação.");
    } finally {
      setBusy(false);
    }
  }
  return <div className="grid gap-1">
    <Button type="button" size="sm" variant={id ? "ghost" : "secondary"} disabled={busy} onClick={() => void mark()}>
      {busy ? "Marcando…" : id ? "Marcar como lida" : "Marcar todas como lidas"}
    </Button>
    {error && <p role="alert" className="text-sm text-error">{error}</p>}
  </div>;
}
