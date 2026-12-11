"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CourseReview } from "@/entities/course-authoring";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { Alert, Button, Card, Checkbox, TextareaField } from "@/shared/ui";

async function decide(courseId: string, decision: "approve" | "changes", comment: string, revision: number | undefined, criteria: boolean[]) {
  if (env.useMocks) return delay(500);
  await http(`/admin/courses/${courseId}/review`, { method: "POST", body: JSON.stringify({ decision, comment, revision, criteria }) });
}

/** T37: checklist de revisão; só publica com todos os itens conferidos. */
export function CourseReviewPanel({ review }: { review: CourseReview }) {
  const router = useRouter();
  const [checks, setChecks] = useState(review.checklist.map((c) => c.ok));
  const [comment, setComment] = useState(review.suggestedComment);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const all = checks.every(Boolean);

  const send = async (decision: "approve" | "changes") => {
    if (decision === "approve" && !all) return setError("Marque todos os itens do checklist antes de publicar.");
    if (decision === "changes" && comment.trim().length < 10) return setError("Escreva para o instrutor o que precisa ser ajustado.");
    setError(null);
    setBusy(true);
    try {
      await decide(review.id, decision, comment, review.revision, checks);
      router.push(`/admin/cursos?decisao=${decision === "approve" ? "publicado" : "ajustes"}`);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível registrar a revisão.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-3 p-6">
        <h2 className="font-semibold">Checklist de revisão</h2>
        {review.checklist.map((c, i) => (
          <Checkbox key={c.label} label={c.label} checked={checks[i]} onChange={(e) => setChecks((cs) => cs.map((v, j) => (j === i ? e.target.checked : v)))} />
        ))}
      </Card>
      <TextareaField label="Comentário para o instrutor" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
      {error && <Alert tone="error" title={error} />}
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" disabled={busy} onClick={() => send("changes")}>
          Pedir ajustes
        </Button>
        <Button disabled={busy || !all || review.ready === false} onClick={() => send("approve")}>
          Aprovar e publicar
        </Button>
      </div>
    </div>
  );
}
