"use client";

import type { AssessmentDto, QuestionFilters } from "@eduflow/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { http } from "@/shared/api";
import { Alert, Button, ButtonLink, Card, Container, TextField } from "@/shared/ui";

export function StartAssessmentForm({ filters, total, questionId }: { filters: QuestionFilters; total: number; questionId?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"PRACTICE" | "MOCK">("PRACTICE");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const max = Math.min(total, 100);

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const count = questionId ? 1 : Number(fields.get("count"));
    setBusy(true);
    setError("");
    try {
      const attempt = await http<AssessmentDto>("/me/assessments", {
        method: "POST",
        body: JSON.stringify(mode === "MOCK"
          ? { mode, count, filters, minutes: Number(fields.get("minutes")) }
          : { mode, count, filters, questionId }),
      });
      router.push(`/questoes/resolver?sessao=${attempt.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível iniciar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={start} className="flex flex-wrap items-end gap-3">
      {!questionId && <>
        <label className="grid gap-1 text-sm font-semibold">Modo
          <select className="rounded-md border border-border bg-surface p-2" value={mode} onChange={(event) => setMode(event.target.value === "MOCK" ? "MOCK" : "PRACTICE")}>
            <option value="PRACTICE">Treino com comentários</option>
            <option value="MOCK">Simulado cronometrado</option>
          </select>
        </label>
        <TextField key={max} label="Quantidade" name="count" type="number" min={1} max={max} defaultValue={Math.min(10, max)} required />
        {mode === "MOCK" && <TextField label="Duração em minutos" name="minutes" type="number" min={1} max={300} defaultValue={30} required />}
      </>}
      <Button type="submit" disabled={busy} variant={questionId ? "secondary" : "primary"}>
        {busy ? "Iniciando…" : questionId ? "Resolver questão" : mode === "MOCK" ? "Iniciar simulado" : "Iniciar treino"}
      </Button>
      {error && <p role="alert" className="w-full text-sm text-danger">{error}</p>}
    </form>
  );
}

export function AssessmentPlayer({ initial }: { initial: AssessmentDto }) {
  const [data, setData] = useState(initial);
  const [position, setPosition] = useState(0);
  const [choice, setChoice] = useState<number | null>(initial.items[0]?.selected ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState<number | null>(null);
  const item = data.items[position];
  const expired = seconds === 0 && !data.finishedAt;
  const locked = Boolean(data.finishedAt || expired || (data.mode === "PRACTICE" && item?.feedback));

  useEffect(() => {
    if (!data.expiresAt || data.finishedAt) return;
    const remaining = Date.parse(data.expiresAt) - Date.parse(data.serverNow);
    const started = performance.now();
    let requested = false;
    const update = () => {
      const left = Math.max(0, Math.ceil((remaining - (performance.now() - started)) / 1000));
      setSeconds(left);
      if (left > 0 || requested) return;
      requested = true;
      void http<AssessmentDto>(`/me/assessments/${data.id}`, { cache: "no-store" })
        .then((result) => setData(result))
        .catch((err: Error) => setError(err.message));
    };
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [data.expiresAt, data.finishedAt, data.id, data.serverNow]);

  function go(index: number) {
    setPosition(index);
    setChoice(data.items[index]?.selected ?? null);
  }

  async function save(finish: boolean) {
    if (!item || (!finish && choice === null)) return;
    setError("");
    setBusy(true);
    try {
      const path = `/me/assessments/${data.id}`;
      const result = await http<AssessmentDto>(finish ? `${path}/finish` : `${path}/answers/${item.id}`, finish
        ? { method: "POST" }
        : { method: "PUT", body: JSON.stringify({ selected: choice }) });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  if (!item) return null;
  const answered = data.items.filter(({ selected }) => selected !== null).length;
  return (
    <Container className="flex max-w-4xl flex-col gap-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">{data.mode === "MOCK" ? "Simulado" : "Treino de questões"}</h1>
        <ButtonLink href="/questoes" variant="secondary">Banco de questões</ButtonLink>
      </header>
      <p>{answered} de {data.items.length} respondidas
        {seconds !== null && !data.finishedAt && <span className="ml-4 font-mono">Tempo restante {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>}
      </p>
      {data.result && <Alert tone="info" title={`Resultado · ${data.result.score}%`}>
        {data.result.correct} acertos em {data.result.total} questões.
      </Alert>}
      {error && <Alert tone="error" title={error} />}
      <Card className="grid gap-4 p-6">
        <p className="text-sm">{item.board} · {item.organ} · {item.discipline} · {item.year}</p>
        <h2 className="whitespace-pre-wrap text-xl font-semibold">{position + 1}. {item.statement}</h2>
        {item.code && <pre className="overflow-auto rounded-md bg-bg p-3"><code>{item.code}</code></pre>}
        <fieldset className="grid gap-2" disabled={locked || busy}>
          <legend className="sr-only">Alternativas</legend>
          {item.options.map((option, index) => (
            <label key={option} className="flex items-baseline gap-3 rounded-md border border-border p-3">
              <input type="radio" name={item.id} checked={choice === index} onChange={() => setChoice(index)} />
              <span>{String.fromCharCode(65 + index)}. {option}</span>
            </label>
          ))}
        </fieldset>
        {item.feedback && <Alert tone={item.feedback.correct ? "success" : "info"} title={`Gabarito: ${String.fromCharCode(65 + item.feedback.correctIndex)}`}>
          <p className="whitespace-pre-wrap">{item.feedback.explanation}</p>
          <a className="underline" href={item.sourceUrl} target="_blank" rel="noreferrer">Consultar prova oficial</a>
        </Alert>}
        {!locked && <Button disabled={busy || choice === null || choice === item.selected} onClick={() => void save(false)}>{data.mode === "MOCK" ? "Salvar resposta" : "Corrigir resposta"}</Button>}
      </Card>
      <div className="flex flex-wrap gap-2">
        {data.items.map(({ id, selected }, index) => (
          <button key={id} type="button" disabled={busy} aria-current={position === index ? "step" : undefined}
            aria-label={`Questão ${index + 1}${selected === null ? "" : ", respondida"}`}
            className={`min-w-10 rounded-md border px-2 py-1 ${position === index ? "border-current font-bold" : "border-border"}`}
            onClick={() => go(index)}>{index + 1}{selected === null ? "" : " ✓"}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {position > 0 && <Button variant="secondary" disabled={busy} onClick={() => go(position - 1)}>Questão anterior</Button>}
        {position < data.items.length - 1 && <Button variant="secondary" disabled={busy} onClick={() => go(position + 1)}>Próxima questão</Button>}
        {!data.finishedAt
          ? <Button disabled={busy} onClick={() => {
              if (expired || window.confirm("Encerrar a sessão e corrigir as questões?")) void save(true);
            }}>{expired ? "Ver resultado" : data.mode === "MOCK" ? "Entregar simulado" : "Encerrar treino"}</Button>
          : <ButtonLink href="/desempenho">Ver desempenho</ButtonLink>}
      </div>
    </Container>
  );
}
