"use client";

import { CODE_LIMIT, type CodeSubmission, type CodeSubmissionDto, type PracticeExercise, type PracticeResult } from "@eduflow/contracts";
import { useEffect, useRef, useState } from "react";
import { http } from "@/shared/api";
import { Alert, Button, IconPlay } from "@/shared/ui";
import { executePython, preloadSandbox } from "../model/browser-sandbox";
import { PythonEditor } from "./python-editor";

const labels: Record<PracticeResult["status"], string> = {
  PASSED: "Todos os testes passaram", FAILED: "Há testes com saída diferente da esperada",
  ERROR: "Erro de execução", TIMEOUT: "Tempo de execução excedido",
};

export function CodeRunner({ file = "exercicio.py", exercise, endpoint, history = [] }: {
  file?: string; exercise: PracticeExercise; endpoint?: string; history?: CodeSubmissionDto[];
}) {
  const [code, setCode] = useState(history[0]?.code ?? exercise.starter);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [pending, setPending] = useState<CodeSubmission>();
  const [error, setError] = useState("");
  const [submissions, setSubmissions] = useState(history);
  const session = useRef<AbortController>(null);

  useEffect(() => {
    void preloadSandbox().catch(() => undefined);
    return () => session.current?.abort();
  }, []);

  async function save(submission: CodeSubmission, signal?: AbortSignal) {
    if (!endpoint) return;
    const saved = await http<CodeSubmissionDto>(endpoint, { method: "POST", body: JSON.stringify(submission), signal });
    setSubmissions((previous) => [saved, ...previous.filter(({ id }) => id !== saved.id)].slice(0, 20));
    setPending(undefined);
  }

  async function run() {
    const current = new AbortController();
    session.current = current;
    setRunning(true);
    setError("");
    try {
      if (pending) {
        await save(pending, current.signal);
        return;
      }
      if (!code.trim() || code.includes("\0") || code.length > CODE_LIMIT) {
        setError(`Informe código válido com até ${CODE_LIMIT.toLocaleString("pt-BR")} caracteres.`);
        return;
      }
      const outcome = await executePython(code, exercise.tests, current.signal);
      setResult(outcome);
      if (!endpoint) return;
      const entry = { id: crypto.randomUUID(), code, result: outcome };
      setPending(entry);
      await save(entry, current.signal);
    } catch (failure) {
      if (!current.signal.aborted) setError(failure instanceof Error ? failure.message : "Não foi possível executar ou salvar a submissão.");
    } finally {
      if (!current.signal.aborted) setRunning(false);
    }
  }

  return (
    <section className="grid min-w-0 gap-4" aria-label="Exercício de código">
      {error && <Alert tone="error" title={error} />}
      <div className="min-w-0 overflow-hidden rounded-lg border border-code-border bg-code-bg text-code-text">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-code-border px-4 py-3">
          <p className="font-mono text-sm">{file} <span className="text-code-muted">Python 3.12</span></p>
          <button type="button" onClick={() => void run()} disabled={running}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60">
            <IconPlay size={14} /> {running ? "Processando…" : pending ? "Tentar salvar novamente" : "Executar"}
          </button>
        </div>
        <PythonEditor value={code} onChange={setCode} />
        <div className="grid gap-2 border-t border-code-border p-4 font-mono text-sm" aria-live="polite">
          <h2 className="font-semibold">Terminal</h2>
          {result ? <>
            {result.stdout && <pre className="whitespace-pre-wrap break-all text-code-string">{result.stdout}</pre>}
            {result.stderr && <pre className="whitespace-pre-wrap break-all text-code-error">{result.stderr}</pre>}
            <p>{labels[result.status]} · {result.testsPassed} de {result.testsTotal} testes · {(result.durationMs / 1000).toLocaleString("pt-BR")} s</p>
            {pending && <p>Resultado disponível. A submissão ainda precisa ser salva.</p>}
          </> : <p className="text-code-muted">Execute o código para ver a saída e o resultado dos testes.</p>}
        </div>
      </div>
      <details>
        <summary className="cursor-pointer font-semibold">Casos de teste</summary>
        <ul className="grid list-disc gap-1 py-2 pl-6">{exercise.tests.map(({ name }, index) => <li key={index}>{name}</li>)}</ul>
      </details>
      {endpoint && <div className="grid gap-2">
        <h2 className="font-semibold">Submissões recentes</h2>
        {submissions.length === 0 && <p className="text-sm text-muted">Nenhuma submissão registrada.</p>}
        <ul className="grid gap-2">
          {submissions.map((entry) => <li key={entry.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
            <span className="text-sm">{new Date(entry.executedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {labels[entry.result.status]} · {entry.result.testsPassed}/{entry.result.testsTotal}</span>
            <Button size="sm" type="button" variant="secondary" disabled={running} onClick={() => {
              setCode(entry.code);
              setResult(entry.result);
            }}>Restaurar código</Button>
          </li>)}
        </ul>
      </div>}
    </section>
  );
}
