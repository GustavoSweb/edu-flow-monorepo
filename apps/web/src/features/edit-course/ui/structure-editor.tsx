"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { DraftLesson, DraftModule } from "@/entities/course-authoring";
import { cn } from "@/shared/lib";
import { Alert, Button, ButtonLink, Card, IconGrip, IconPdf, IconPencil, IconPlay, IconPlus, IconQuestion, StatusPill, inputClass } from "@/shared/ui";
import { env } from "@/shared/config";
import { saveDraft } from "../api/save-draft";

const ICON = { video: IconPlay, pdf: IconPdf, questions: IconQuestion, code: IconPlay, text: IconPdf, link: IconPdf } as const;

function move<T>(xs: T[], from: number, to: number) {
  if (to < 0 || to >= xs.length) return xs;
  const copy = [...xs];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item as T);
  return copy;
}

function InlineAdd({ label, onAdd, block }: { label: string; onAdd: (title: string) => void; block?: boolean }) {
  const [open, setOpen] = useState(false);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const title = String(new FormData(e.currentTarget).get("title") ?? "").trim();
    if (title) onAdd(title);
    setOpen(false);
  };
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "flex items-center gap-2 font-semibold",
          block ? "w-full justify-center rounded-lg border border-border-strong bg-surface py-3 text-fg hover:border-muted" : "text-link",
        )}
      >
        <IconPlus size={18} /> {label}
      </button>
    );
  return (
    <form onSubmit={submit} className="flex gap-2">
      <label className="sr-only" htmlFor={`add-${label}`}>
        {label}
      </label>
      <input id={`add-${label}`} name="title" autoFocus placeholder="Título" className={cn(inputClass, "border-border-strong py-2")} />
      <button type="submit" className="rounded-md bg-action px-4 text-sm font-semibold text-on-action">
        Adicionar
      </button>
      <button type="button" onClick={() => setOpen(false)} className="px-2 text-sm text-muted">
        Cancelar
      </button>
    </form>
  );
}

/** T23: módulos e aulas. A ordem muda com os botões ↑ ↓ (acessível por teclado, no lugar do arrastar). */
export function StructureEditor({ courseId, initial, initialRevision, formId, nextHref, priceDefined }: {
  courseId: string; initial: DraftModule[]; initialRevision?: number; formId?: string; nextHref?: string; priceDefined: boolean;
}) {
  const router = useRouter();
  const [modules, setModules] = useState(initial);
  const [revision, setRevision] = useState(initialRevision);
  const [savedLessons, setSavedLessons] = useState(() => new Set(initial.flatMap((module) => module.lessons.map((lesson) => lesson.id))));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const allLessons = modules.flatMap((module) => module.lessons);
  const missing = allLessons.filter((lesson) => lesson.configured === false).length;

  async function save(destination?: string) {
    if (busy) return;
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      const result = await saveDraft(courseId, "structure", { revision, modules });
      if (result) {
        setRevision(result.revision);
        setSavedLessons(new Set(result.modules.flatMap((module) => module.lessons.map((lesson) => lesson.id))));
      }
      setSaved(true);
      if (destination) router.push(destination);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível salvar a estrutura.");
    } finally {
      setBusy(false);
    }
  }

  const update = (i: number, fn: (m: DraftModule) => DraftModule) => setModules((ms) => ms.map((m, j) => (j === i ? fn(m) : m)));
  const moveBtn = "grid size-7 place-items-center rounded text-muted hover:bg-sunken disabled:opacity-30";

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22.5rem)]">
      <div className="flex min-w-0 flex-col gap-4">
        <Alert tone={missing ? "warning" : "info"} title="Todas as aulas precisam de conteúdo antes da revisão">
          {missing > 0 && <p className="font-semibold">{missing === 1 ? "1 aula sem conteúdo." : `${missing} aulas sem conteúdo.`}</p>}
          <p>Use <strong>Editar aula</strong> ou <strong>Salvar e editar</strong> para adicionar texto, videoaula, PDF, link ou exercício de código. Você pode salvar o rascunho enquanto prepara o conteúdo.</p>
        </Alert>
        {!env.useMocks && <form id={formId} onSubmit={(event) => { event.preventDefault(); void save(nextHref); }} />}
        {modules.map((m, i) => (
          <Card key={m.id} className="flex flex-col gap-3 p-5">
            <div className="flex items-center gap-2">
              <IconGrip className="text-muted" />
              <h2 className="flex-1 font-semibold">
                Módulo {i + 1} · {m.title}
              </h2>
              <button type="button" className={moveBtn} aria-label={`Subir módulo ${m.title}`} disabled={i === 0} onClick={() => setModules((ms) => move(ms, i, i - 1))}>
                ↑
              </button>
              <button
                type="button"
                className={moveBtn}
                aria-label={`Descer módulo ${m.title}`}
                disabled={i === modules.length - 1}
                onClick={() => setModules((ms) => move(ms, i, i + 1))}
              >
                ↓
              </button>
            </div>
            <ul className="flex flex-col gap-2">
              {m.lessons.map((l: DraftLesson, k) => {
                const Icon = ICON[l.kind];
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-bg px-3 py-2.5 text-[15px]">
                    <IconGrip size={16} className="text-muted" />
                    <Icon size={18} className="text-action" />
                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <p className="font-medium">{l.title}</p>
                      {l.configured === false ? <StatusPill tone="warning">Sem conteúdo</StatusPill>
                        : l.configured ? <StatusPill tone="success">Conteúdo salvo</StatusPill>
                        : <p className="text-xs text-muted">{l.length}</p>}
                    </div>
                    <button type="button" className={moveBtn} aria-label={`Subir ${l.title}`} disabled={k === 0} onClick={() => update(i, (mm) => ({ ...mm, lessons: move(mm.lessons, k, k - 1) }))}>
                      ↑
                    </button>
                    <button
                      type="button"
                      className={moveBtn}
                      aria-label={`Descer ${l.title}`}
                      disabled={k === m.lessons.length - 1}
                      onClick={() => update(i, (mm) => ({ ...mm, lessons: move(mm.lessons, k, k + 1) }))}
                    >
                      ↓
                    </button>
                    {env.useMocks || savedLessons.has(l.id) ? (
                      <ButtonLink href={`/instrutor/cursos/${courseId}/aulas/${l.id}`} size="sm" variant="secondary" aria-label={`Editar aula: ${l.title}`}>
                        <IconPencil size={16} /> Editar aula
                      </ButtonLink>
                    ) : (
                      <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void save(`/instrutor/cursos/${courseId}/aulas/${l.id}`)}>
                        <IconPencil size={16} /> Salvar e editar
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            <InlineAdd
              label="Adicionar aula"
              onAdd={(title) => update(i, (mm) => ({ ...mm, lessons: [...mm.lessons, { id: crypto.randomUUID(), title, kind: env.useMocks ? "video" : "text", length: "Sem conteúdo", configured: false }] }))}
            />
          </Card>
        ))}
        <InlineAdd block label="Adicionar módulo" onAdd={(title) => setModules((ms) => [...ms, { id: crypto.randomUUID(), title, lessons: [] }])} />
        {!env.useMocks && <Button className="self-start" variant="secondary" disabled={busy} onClick={() => void save()}>{busy ? "Salvando…" : "Salvar estrutura"}</Button>}
        {saved && <Alert tone="success" title="Estrutura salva." />}
        {error && <Alert tone="error" title={error} />}
      </div>
      <div className="flex flex-col gap-5">
        <Card className="flex flex-col gap-3 p-6">
          <h2 className="font-semibold">Para publicar</h2>
          <ul className="flex flex-col gap-2 text-[15px]">
            {[
              { label: "Pelo menos 1 módulo", ok: modules.length > 0 },
              { label: "Pelo menos 1 aula", ok: allLessons.length > 0 },
              { label: "Todas as aulas com conteúdo", ok: allLessons.length > 0 && missing === 0 },
              { label: "Preço definido", ok: priceDefined },
            ].map((c) => (
              <li key={c.label} className={cn("flex items-center gap-3", !c.ok && "text-muted")}>
                <span aria-hidden="true" className={cn("size-3.5 rounded-full border-2", c.ok ? "border-success bg-success" : "border-line")} />
                {c.label}
                <span className="sr-only">{c.ok ? "(feito)" : "(pendente)"}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
