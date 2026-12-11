"use client";

import type { CourseProgressDto } from "@eduflow/contracts";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ApiRequestError, delay, http } from "@/shared/api";
import { Alert, Button, ButtonLink, IconCheck } from "@/shared/ui";
import { watchedEnough } from "../model/watched-enough";

type CompletionProps = { lessonId: string; slug?: string; initiallyDone?: boolean };

function useCompletion({ lessonId, slug, initiallyDone = false }: CompletionProps) {
  const router = useRouter();
  const [localDone, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<CourseProgressDto | null>(null);
  const inFlight = useRef(false);
  const done = initiallyDone || localDone;

  async function complete() {
    if (inFlight.current || done) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (slug) {
        const path = `/me/enrollments/${encodeURIComponent(slug)}/lessons/${lessonId}/complete`;
        const save = () => http<CourseProgressDto>(path, { method: "POST" });
        const result = await save().catch(async (failure: unknown) => {
          if (!(failure instanceof ApiRequestError) || failure.status !== 401) throw failure;
          await http("/auth/refresh", { method: "POST" });
          return save();
        });
        setProgress(result);
        router.refresh();
      } else {
        await delay(300);
      }
      setDone(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível registrar a conclusão.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return { complete, done, busy, error, progress };
}

function CompletionControls({ complete, done, busy, error, progress }: ReturnType<typeof useCompletion>) {
  return (
    <div className="flex flex-col items-start gap-3">
      <Button variant="secondary" disabled={busy || done} aria-live="polite" onClick={() => void complete()}>
        <IconCheck size={18} /> {done ? "Aula concluída" : busy ? "Registrando…" : "Marcar como concluída"}
      </Button>
      {error && <Alert tone="error" title={error} />}
      {progress?.certificate && <ButtonLink href="/certificados" variant="secondary">Meus certificados</ButtonLink>}
    </div>
  );
}

export function CompleteLessonButton(props: CompletionProps) {
  return <CompletionControls {...useCompletion(props)} />;
}

export function LessonVideo({ title, url, allowDownload, ...completionProps }: CompletionProps & {
  title: string; url: string; allowDownload: boolean;
}) {
  const completion = useCompletion(completionProps);
  const autoAttempt = useRef(false);

  function advance(video: HTMLVideoElement) {
    if (!completion.done && !completion.busy && !autoAttempt.current && watchedEnough(video)) {
      autoAttempt.current = true;
      void completion.complete();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <video aria-label={title} className="aspect-video w-full rounded-lg bg-code-bg" src={url}
        controls controlsList={allowDownload ? undefined : "nodownload"} preload="metadata"
        onTimeUpdate={(event) => advance(event.currentTarget)} onEnded={(event) => advance(event.currentTarget)} />
      <CompletionControls {...completion} />
    </div>
  );
}
