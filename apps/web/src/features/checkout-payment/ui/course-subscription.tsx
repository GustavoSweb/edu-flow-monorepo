"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { http } from "@/shared/api";
import { Button } from "@/shared/ui";

export function CourseSubscriptionAction({ slug, cancelId, label }: {
  slug: string; cancelId?: string; label: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    setBusy(true);
    setError("");
    try {
      if (cancelId) {
        await http(`/subscriptions/${cancelId}/cancel`, { method: "POST" });
        router.refresh();
      } else {
        const result = await http<{ url: string }>("/subscriptions", { method: "POST", body: JSON.stringify({ slug }) });
        window.location.assign(result.url);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível atualizar a assinatura.");
    } finally {
      setBusy(false);
    }
  }
  return <div className="grid justify-items-start gap-2">
    <Button variant="secondary" size="sm" disabled={busy} onClick={() => void submit()}>{label}</Button>
    {error && <p role="alert" className="text-sm text-error">{error}</p>}
  </div>;
}
