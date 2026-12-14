"use client";

import { COURSE_AREAS, CourseInfoSchema, EXAM_BOARDS } from "@eduflow/contracts";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { CourseDraft } from "@/entities/course-authoring";
import { Alert, Badge, Button, Card, IconUpload, SelectField, TextareaField, TextField } from "@/shared/ui";
import { env } from "@/shared/config";
import { createCourse, saveDraft } from "../api/save-draft";

/** T22: dados do curso, com a capa automática atualizando ao vivo. */
export function CourseInfoForm({ draft, formId, nextHref }: { draft: CourseDraft; formId: string; nextHref: string }) {
  const router = useRouter();
  const [title, setTitle] = useState(draft.title);
  const [area, setArea] = useState(draft.area);
  const [board, setBoard] = useState(draft.examBoard);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const next: Record<string, string> = {};
    if ((data.title ?? "").trim().length < 5) next.title = "Dê um título com pelo menos 5 caracteres.";
    if ((data.description ?? "").trim().length < 30) next.description = "Descreva o curso com pelo menos 30 caracteres.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setFailure(null);
    try {
      if (env.useMocks) {
        await saveDraft(draft.id, "info", data);
        router.push(nextHref);
        return;
      }
      const parsed = CourseInfoSchema.safeParse({ ...data, hours: Number(data.hours) });
      if (!parsed.success) {
        setErrors(Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message])));
        return;
      }
      const saved = draft.id === "novo"
        ? await createCourse(parsed.data)
        : await saveDraft(draft.id, "info", { ...parsed.data, revision: draft.revision });
      if (saved) router.push(`/instrutor/cursos/${saved.id}/estrutura`);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Não foi possível salvar o curso.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
      <Card className="p-6 sm:p-7">
        <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          {failure && <Alert tone="error" title={failure} />}
          {draft.reviewComment && draft.status === "DRAFT" && <Alert tone="warning" title="Ajustes solicitados">{draft.reviewComment}</Alert>}
          <TextField label="Título do curso" name="title" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} />
          <TextField label="Subtítulo" name="subtitle" defaultValue={draft.subtitle} error={errors.subtitle} />
          <TextareaField label="Descrição" name="description" defaultValue={draft.description} error={errors.description} />
          {!env.useMocks && <TextareaField label="Para quem é o curso" name="audience" defaultValue={draft.audience} error={errors.audience} />}
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField label="Área" name="area" value={area} onChange={(e) => setArea(e.target.value)}>
              {COURSE_AREAS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </SelectField>
            <SelectField label="Banca de concurso (opcional)" name="examBoard" value={board} onChange={(e) => setBoard(e.target.value)}>
              <option value="">Sem banca</option>
              {EXAM_BOARDS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </SelectField>
            <TextField label="Carga horária" name="hours" defaultValue={draft.hours} inputMode="numeric" error={errors.hours} />
          </div>
        </form>
      </Card>
      <Card className="flex flex-col gap-4 p-6">
        <h2 className="text-sm font-semibold">Capa do curso</h2>
        <div className="flex aspect-[16/9] flex-col justify-between rounded-md bg-[#1f757b] p-4">
          <Badge tone="dark" className="self-start">
            {board || area}
          </Badge>
          <p className="font-display text-xl leading-tight font-bold text-white">{title || "Título do curso"}</p>
        </div>
        {env.useMocks && <Button variant="secondary" block type="button">
          <IconUpload size={18} /> Trocar imagem
        </Button>}
        <p className="text-xs text-muted">Ou use a capa automática da marca, com a cor da área.</p>
      </Card>
    </div>
  );
}
