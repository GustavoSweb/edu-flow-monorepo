"use client";

import { useEffect, useRef, useState } from "react";
import type { editor } from "monaco-editor";

export function PythonEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<editor.IStandaloneCodeEditor>(null);
  const latestValue = useRef(value);
  const onEdit = useRef(onChange);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    onEdit.current = onChange;
    latestValue.current = value;
    const active = instance.current;
    if (active && active.getValue() !== value) active.setValue(value);
  }, [onChange, value]);

  useEffect(() => {
    let canceled = false;
    void Promise.all([
      import("monaco-editor/editor/editor.api.js"),
      import("monaco-editor/languages/definitions/python/register.js"),
    ]).then(([monaco]) => {
      if (canceled || !container.current) return;
      const browser = globalThis as typeof globalThis & {
        MonacoEnvironment?: { getWorker: () => Worker };
      };
      browser.MonacoEnvironment ??= {
        getWorker: () => new Worker(new URL("monaco-editor/editor/editor.worker.js", import.meta.url), { type: "module" }),
      };
      const active = monaco.editor.create(container.current, {
        value: latestValue.current, language: "python", theme: "vs-dark", ariaLabel: "Editor de código Python",
        automaticLayout: true, minimap: { enabled: false }, tabSize: 4, insertSpaces: true, scrollBeyondLastLine: false,
        fontFamily: "monospace", fontSize: 14, wordWrap: "on", accessibilitySupport: "auto",
      });
      instance.current = active;
      active.onDidChangeModelContent(() => onEdit.current(active.getValue()));
    }).catch(() => { if (!canceled) setFallback(true); });
    return () => {
      canceled = true;
      const model = instance.current?.getModel();
      instance.current?.dispose();
      model?.dispose();
      instance.current = null;
    };
  }, []);

  return fallback
    ? <textarea aria-label="Editor de código Python" className="min-h-72 w-full bg-code-bg p-4 font-mono" value={value}
        onChange={(event) => onChange(event.target.value)} spellCheck={false} />
    : <div ref={container} className="h-72 min-w-0" />;
}
