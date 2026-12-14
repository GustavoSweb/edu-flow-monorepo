"use client";

import { CODE_LIMIT, LESSON_MEDIA_LIMIT, LessonMediaSchema, SaveLessonSchema, type LessonDraftDto, type LessonKind, type SampleUpload } from "@eduflow/contracts";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { http } from "@/shared/api";
import { Alert, Button, Card, Checkbox, IconUpload, SelectField, TextareaField, TextField } from "@/shared/ui";
import { saveDraft } from "../api/save-draft";

function uploadMedia(url: string, form: FormData, onProgress: (value: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded * 100 / event.total));
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else reject(new Error("O armazenamento recusou o arquivo. Selecione o arquivo e tente novamente."));
    };
    request.onerror = () => reject(new Error("A conexão falhou durante o envio. Tente novamente."));
    request.send(form);
  });
}

export function CatalogLessonForm({ courseId, revision, lesson, moduleLabel }: {
  courseId: string; revision: number; lesson: LessonDraftDto; moduleLabel: string;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<LessonKind>(lesson.kind === "TEXT" && !lesson.content && !lesson.description ? "VIDEO" : lesson.kind);
  const [fileName, setFileName] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [cases, setCases] = useState(lesson.practice?.tests.length ?? 1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mediaType = kind === "VIDEO" ? "video/mp4" : kind === "PDF" ? "application/pdf" : undefined;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const file = form.get("file");
    setError(null);
    setProgress(null);
    setBusy(true);
    try {
      const data = SaveLessonSchema.parse({
        revision, kind, title: form.get("title"), description: form.get("description"),
        content: form.get("content") ?? "", freePreview: form.has("freePreview"), allowDownload: form.has("allowDownload"),
        practice: kind === "CODE" ? {
          starter: form.get("starter"),
          tests: Array.from({ length: cases }, (_, index) => ({
            name: form.get(`case-name-${index}`), stdin: form.get(`case-input-${index}`), expectedOutput: form.get(`case-output-${index}`),
          })),
        } : undefined,
      });
      let upload: { id: string; name: string } | undefined;
      if (mediaType && file instanceof File && file.size > 0) {
        const { contentType } = LessonMediaSchema.parse({ contentType: file.type });
        if (contentType !== mediaType || file.size > LESSON_MEDIA_LIMIT[mediaType]) {
          throw new Error("O arquivo deve ser MP4 de até 2 GB ou PDF de até 50 MB, conforme o tipo selecionado.");
        }
        const signed = await http<SampleUpload>(`/instructor/courses/${courseId}/lessons/${lesson.id}/upload`, {
          method: "POST", body: JSON.stringify({ contentType }),
        });
        const payload = new FormData();
        for (const [key, value] of Object.entries(signed.fields)) payload.append(key, value);
        payload.append("file", file);
        setProgress(0);
        await uploadMedia(signed.url, payload, setProgress);
        setProgress(null);
        upload = { id: signed.id, name: file.name };
      } else if (mediaType && (kind !== lesson.kind || !lesson.assetName)) {
        throw new Error("Escolha o arquivo desta aula.");
      }
      await saveDraft(courseId, `lessons/${lesson.id}`, { ...data, upload });
      router.push(`/instrutor/cursos/${courseId}/estrutura`);
      router.refresh();
    } catch (failure) {
      const parsed = failure instanceof Error ? failure : null;
      setError(parsed?.name === "ZodError" ? "Revise o título e o conteúdo da aula." : parsed?.message ?? "Não foi possível salvar a aula.");
    } finally {
      setProgress(null);
      setBusy(false);
    }
  }

  return (
    <Card className="p-6 sm:p-7">
      <form onSubmit={save} className="flex max-w-3xl flex-col gap-5">
        <div><h2 className="font-display text-xl font-bold">Conteúdo da aula</h2><p className="mt-1 text-sm text-muted">{moduleLabel}</p></div>
        <TextField label="Título da aula" name="title" defaultValue={lesson.title} required maxLength={150} />
        <SelectField label="Tipo de conteúdo" value={kind} disabled={busy} onChange={(event) => { setKind(event.target.value as LessonKind); setFileName(""); }}>
          <option value="TEXT">Texto</option><option value="LINK">Link</option>
          <option value="VIDEO">Videoaula (MP4)</option><option value="PDF">PDF</option>
          <option value="CODE">Exercício de código (Python)</option>
        </SelectField>
        <TextareaField label="Descrição da aula" name="description" defaultValue={lesson.description} maxLength={8000} />
        {kind === "TEXT" && <TextareaField label="Conteúdo da aula" name="content" rows={8} defaultValue={lesson.kind === kind ? lesson.content : ""} required />}
        {kind === "LINK" && <TextField label="Endereço" name="content" type="url" placeholder="https://" defaultValue={lesson.kind === kind ? lesson.content : ""} required />}
        {kind === "CODE" && <div className="grid gap-4">
          <TextareaField label="Código inicial" name="starter" rows={8} maxLength={CODE_LIMIT} defaultValue={lesson.practice?.starter ?? ""} spellCheck={false} />
          <p className="text-sm text-muted">Cada caso executa o programa com uma entrada e compara o texto impresso com a saída esperada.</p>
          {Array.from({ length: cases }, (_, index) => {
            const test = lesson.practice?.tests[index];
            return <fieldset key={index} className="grid gap-3 rounded-md border border-border p-4">
              <legend className="px-2 font-semibold">Caso {index + 1}</legend>
              <TextField label="Descrição do teste" name={`case-name-${index}`} defaultValue={test?.name} maxLength={100} required />
              <TextareaField label="Entrada padrão" name={`case-input-${index}`} defaultValue={test?.stdin} rows={2} maxLength={2000} />
              <TextareaField label="Saída esperada" name={`case-output-${index}`} defaultValue={test?.expectedOutput} rows={2} maxLength={2000} />
            </fieldset>;
          })}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" disabled={cases >= 8} onClick={() => setCases(cases + 1)}>Adicionar caso</Button>
            <Button type="button" variant="secondary" disabled={cases <= 1} onClick={() => setCases(cases - 1)}>Remover último caso</Button>
          </div>
        </div>}
        {mediaType && (
          <div className="flex flex-col gap-2">
            <label htmlFor="lesson-media" className="flex cursor-pointer flex-col items-start gap-2 rounded-lg border border-dashed border-border-strong bg-sunken p-4 focus-within:ring-2 focus-within:ring-focus">
              <span className="flex items-center gap-2 font-semibold"><IconUpload size={18} />{kind === "VIDEO" ? "Selecionar videoaula" : "Selecionar material PDF"}</span>
              <span className="text-sm text-muted">{kind === "VIDEO" ? "MP4 de até 2 GB." : "PDF de até 50 MB."} O arquivo é enviado ao salvar a aula.</span>
              <input key={mediaType} id="lesson-media" name="file" type="file" accept={mediaType} disabled={busy} className="sr-only"
                onChange={(event) => setFileName(event.target.files?.[0]?.name ?? "")} />
              {fileName && <span className="max-w-full text-sm font-medium [overflow-wrap:anywhere]">Selecionado: {fileName}</span>}
            </label>
            {progress !== null && <div className="grid gap-1" role="status">
              <label htmlFor="lesson-upload-progress" className="text-sm text-muted">{progress === 100 ? "Validando arquivo…" : `Enviando arquivo: ${progress}%`}</label>
              <progress id="lesson-upload-progress" max={100} value={progress} className="w-full accent-action" />
            </div>}
            {kind === lesson.kind && lesson.assetUrl && (
              <a href={lesson.assetUrl} target="_blank" rel="noreferrer" className="text-link underline [overflow-wrap:anywhere]">Arquivo atual: {lesson.assetName}</a>
            )}
            <Checkbox name="allowDownload" label="Liberar download do material" defaultChecked={lesson.allowDownload} />
          </div>
        )}
        <Checkbox name="freePreview" label="Aula gratuita (prévia)" defaultChecked={lesson.freePreview} />
        {error && <Alert tone="error" title={error} />}
        <Button type="submit" disabled={busy} className="self-start">{progress !== null ? "Enviando arquivo…" : busy ? "Salvando…" : fileName ? "Enviar arquivo e salvar aula" : "Salvar aula"}</Button>
      </form>
    </Card>
  );
}
