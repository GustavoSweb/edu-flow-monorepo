"use client";

import { useState } from "react";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { cn } from "@/shared/lib";
import { IconPlay } from "@/shared/ui";

type TestResult = { name: string; passed: boolean };
type RunResult = { stdout: string; tests: TestResult[]; seconds: number; error?: string };

/**
 * Simulação local do sandbox (T13 prática). Na API real o código vai para o executor isolado
 * (container sem rede, limite de CPU e memória) e volta com stdout e o resultado dos testes.
 */
function simulate(code: string, tests: string[]): RunResult {
  const usesStack = /\.append\(/.test(code) && /\.pop\(/.test(code);
  const returns = /return\s+resultado/.test(code);
  const syntaxOk = /def\s+inverter\s*\(/.test(code);
  if (!syntaxOk) return { stdout: "", tests: tests.map((name) => ({ name, passed: false })), seconds: 0.2, error: "NameError: name 'inverter' is not defined" };
  const ok = usesStack && returns;
  return {
    stdout: ok ? "latide" : "",
    tests: tests.map((name, i) => ({ name, passed: i === 2 ? usesStack : ok })),
    seconds: 0.6,
  };
}

async function run(code: string, tests: string[]): Promise<RunResult> {
  if (env.useMocks) {
    await delay(700);
    return simulate(code, tests);
  }
  return http<RunResult>("/sandbox/run", { method: "POST", body: JSON.stringify({ language: "python", code }) });
}

export function CodeRunner({ file, runtime, starter, tests }: { file: string; runtime: string; starter: string; tests: string[] }) {
  const [code, setCode] = useState(starter);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const lines = code.split("\n").length;

  const onRun = async () => {
    setRunning(true);
    try {
      setResult(await run(code, tests));
    } finally {
      setRunning(false);
    }
  };

  const passed = result?.tests.filter((t) => t.passed).length ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="overflow-hidden rounded-lg border border-code-border bg-code-bg text-code-text">
        <div className="flex items-center justify-between border-b border-code-border px-4 py-3">
          <p className="flex items-center gap-3 font-mono text-sm">
            <span aria-hidden="true" className="size-2 rounded-full bg-accent" />
            {file} <span className="text-code-muted">{runtime}</span>
          </p>
          <button
            type="button"
            onClick={onRun}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-bold text-on-accent hover:brightness-95 disabled:opacity-60"
          >
            <IconPlay size={14} fill="currentColor" /> {running ? "Executando…" : "Executar"}
          </button>
        </div>
        <div className="flex font-mono text-[14px] leading-7">
          <div aria-hidden="true" className="py-4 pr-3 pl-4 text-right text-code-muted select-none">
            {Array.from({ length: lines }, (_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
          <label htmlFor="editor" className="sr-only">
            Editor de código Python
          </label>
          <textarea
            id="editor"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            rows={lines}
            className="min-h-[240px] flex-1 resize-none bg-transparent py-4 pr-4 whitespace-pre text-code-text caret-accent outline-none"
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                e.preventDefault();
                const el = e.currentTarget;
                const { selectionStart: s, selectionEnd: end } = el;
                setCode(code.slice(0, s) + "    " + code.slice(end));
                requestAnimationFrame(() => el.setSelectionRange(s + 4, s + 4));
              }
            }}
          />
        </div>
        <div className="border-t border-code-border px-4 py-4 font-mono text-sm" aria-live="polite">
          <p className="mb-2 text-xs tracking-[0.1em] text-code-muted uppercase">Terminal</p>
          {result ? (
            <>
              <p>$ python {file}</p>
              {result.stdout && <p className="text-code-string">{result.stdout}</p>}
              {result.error && <p className="text-code-error">{result.error}</p>}
              <p className={passed === tests.length ? "text-code-string" : "text-code-error"}>
                {passed === tests.length ? "✓" : "✗"} {passed} de {tests.length} testes passaram · {result.seconds.toLocaleString("pt-BR")} s
              </p>
            </>
          ) : (
            <p className="text-code-muted">Clique em Executar para rodar o código e os testes.</p>
          )}
          <p>
            $ <span className="cursor-marca" />
          </p>
        </div>
      </div>

      <ul className="flex flex-col gap-2">
        {tests.map((t, i) => {
          const r = result?.tests[i];
          return (
            <li key={t} className="flex items-center gap-3 rounded-md border border-border bg-surface px-4 py-3 text-[15px]">
              <span aria-hidden="true" className={cn("size-3 rounded-full", !r ? "bg-line" : r.passed ? "bg-success" : "bg-error")} />
              <span className="flex-1">{t}</span>
              <span className={cn("font-mono text-xs font-semibold", !r ? "text-muted" : r.passed ? "text-success" : "text-error")}>
                {!r ? "pendente" : r.passed ? "passou" : "falhou"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
