"use client";

import { useState } from "react";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { Button, IconCheck } from "@/shared/ui";

async function complete(lessonId: string) {
  if (env.useMocks) return delay(300);
  await http(`/me/lessons/${lessonId}/complete`, { method: "POST" });
}

/** Marca a aula como concluída (vídeos também concluem sozinhos aos 90% assistidos, RN-16). */
export function CompleteLessonButton({ lessonId }: { lessonId: string }) {
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      disabled={busy || done}
      aria-live="polite"
      onClick={async () => {
        setBusy(true);
        await complete(lessonId).finally(() => setBusy(false));
        setDone(true);
      }}
    >
      <IconCheck size={18} /> {done ? "Aula concluída" : "Marcar como concluída"}
    </Button>
  );
}
