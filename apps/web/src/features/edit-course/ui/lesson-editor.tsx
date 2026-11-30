"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/shared/lib";
import { Alert, Button, Card, Checkbox, Chip, IconPlay, IconUpload, SelectField, TextareaField, TextField } from "@/shared/ui";
import { saveDraft } from "../api/save-draft";

const TYPES = ["Vídeo", "PDF", "Texto", "Link", "Prática de código"] as const;
const ACCEPT = { video: ["video/mp4"], pdf: ["application/pdf"] };
const LIMIT = { video: 2 * 1024 ** 3, pdf: 50 * 1024 ** 2 };

type Upload = { name: string; size: number; progress: number };

const gb = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} GB` : `${Math.max(1, Math.round(n / 1024 ** 2))} MB`);

/**
 * T24: editor de aula. Na API real o arquivo sobe direto para o S3 (MinIO no dev) por URL pré-assinada;
 * aqui o progresso é simulado.
 */
export function LessonEditor({ courseId, moduleLabel, initialTitle }: { courseId: string; moduleLabel: string; initialTitle: string }) {
  const [type, setType] = useState<(typeof TYPES)[number]>("Vídeo");
  const [upload, setUpload] = useState<Upload | null>({ name: "aula-02-direitos-fundamentais.mp4", size: 1.2 * 1024 ** 3, progress: 64 });
  const [rejected, setRejected] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [dragging, setDragging] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!upload || upload.progress >= 100) return;
    timer.current = setInterval(() => setUpload((u) => (u ? { ...u, progress: Math.min(100, u.progress + 4) } : u)), 250);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [upload?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const accept = (file: File) => {
    const ok = [...ACCEPT.video, ...ACCEPT.pdf].includes(file.type);
    const limit = ACCEPT.pdf.includes(file.type) ? LIMIT.pdf : LIMIT.video;
    if (!ok || file.size > limit) {
      setRejected(`“${file.name}” não pôde ser enviado. Envie MP4 até 2 GB ou PDF até 50 MB.`);
      return;
    }
    setRejected(null);
    setUpload({ name: file.name, size: file.size, progress: 0 });
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
      <Card className="flex flex-col gap-5 p-6 sm:p-7">
        <p className="font-mono text-sm text-muted">{moduleLabel}</p>
        <TextField label="Título da aula" defaultValue={initialTitle} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">Tipo de conteúdo</legend>
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => (
              <Chip key={t} active={type === t} onClick={() => setType(t)}>
                {t}
              </Chip>
            ))}
          </div>
        </fieldset>

        {(type === "Vídeo" || type === "PDF") && (
          <>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files[0];
                if (f) accept(f);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed px-6 py-8 text-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus",
                dragging ? "border-action bg-action-soft" : "border-border-strong bg-sunken",
              )}
            >
              <span className="grid size-11 place-items-center rounded-md bg-action-soft text-action">
                <IconUpload />
              </span>
              <span className="font-semibold">Arraste o {type === "PDF" ? "PDF" : "vídeo"} aqui ou clique para escolher</span>
              <span className="text-sm text-muted">MP4 até 2 GB · PDF até 50 MB</span>
              <input type="file" accept="video/mp4,application/pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && accept(e.target.files[0])} />
            </label>
            {upload && (
              <div className="flex items-center gap-3 rounded-md border border-border px-4 py-3">
                <IconPlay className="shrink-0 text-action" />
                <div className="flex flex-1 flex-col gap-2">
                  <p className="flex justify-between gap-3 text-[15px] font-semibold">
                    <span className="truncate">{upload.name}</span>
                    <span className="font-mono text-xs font-normal text-muted" aria-live="polite">
                      {upload.progress < 100 ? `${upload.progress}%` : "enviado"} · {gb(upload.size)}
                    </span>
                  </p>
                  <span className="h-1.5 overflow-hidden rounded-full bg-sunken">
                    <span className="block h-full rounded-full bg-action transition-[width]" style={{ width: `${upload.progress}%` }} />
                  </span>
                </div>
              </div>
            )}
            {rejected && (
              <Alert tone="error" title="Formato não suportado.">
                {rejected}
              </Alert>
            )}
          </>
        )}
        {type === "Link" && <TextField label="Endereço" placeholder="https://" />}
        {type === "Prática de código" && (
          <Alert tone="info" title="Prática de código">
            Escreva o código inicial e os testes; o aluno executa no sandbox em Python 3.12.
          </Alert>
        )}
        <TextareaField
          label="Descrição da aula"
          rows={type === "Texto" ? 8 : 3}
          defaultValue="Direitos individuais e coletivos (art. 5º), remédios constitucionais e como a FGV costuma cobrar o tema."
        />
      </Card>
      <Card className="flex flex-col gap-4 p-6">
        <h2 className="font-semibold">Configurações</h2>
        <Checkbox label="Aula gratuita (prévia)" />
        <Checkbox label="Liberar download do material" defaultChecked />
        <SelectField label="Questões ao fim da aula" defaultValue="10">
          <option value="0">Nenhuma</option>
          <option value="5">5 questões · FGV</option>
          <option value="10">10 questões · FGV</option>
          <option value="20">20 questões · FGV</option>
        </SelectField>
        <Button
          block
          disabled={!!upload && upload.progress < 100}
          onClick={async () => {
            await saveDraft(courseId, "lessons", {});
            setSaved(true);
          }}
        >
          {upload && upload.progress < 100 ? "Aguarde o envio…" : "Salvar aula"}
        </Button>
        {saved && <Alert tone="success" title="Aula salva." />}
      </Card>
    </div>
  );
}
