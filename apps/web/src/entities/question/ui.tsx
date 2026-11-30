import { Fragment, type ReactNode } from "react";
import { cn } from "@/shared/lib";

/** Etiqueta mono das questões (banca · ano · órgão, disciplina…). */
export function QuestionTag({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "action" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 font-mono text-[11px] font-semibold tracking-[0.08em] uppercase",
        tone === "action" ? "bg-action-soft text-action" : "bg-sunken text-muted",
      )}
    >
      {children}
    </span>
  );
}

const KEYWORDS = new Set(["def", "for", "in", "while", "return", "if", "else", "import", "from"]);

/** Bloco de código com realce simples de Python (palavras-chave, strings, números, comentários). */
export function CodeBlock({ code, className }: { code: string; className?: string }) {
  const lines = code.split("\n");
  return (
    <pre className={cn("overflow-x-auto rounded-md bg-code-bg p-5 font-mono text-[14px] leading-7 text-code-text", className)}>
      <code>
        {lines.map((line, i) => (
          <span key={i} className="block">
            <span aria-hidden="true" className="mr-6 inline-block w-4 text-right text-code-muted select-none">
              {i + 1}
            </span>
            {highlight(line)}
          </span>
        ))}
      </code>
    </pre>
  );
}

function highlight(line: string): ReactNode {
  const commentAt = line.indexOf("#");
  const body = commentAt >= 0 ? line.slice(0, commentAt) : line;
  const parts = body.split(/("[^"]*"|\b\d+\b|\b[A-Za-z_]+\b(?=\()|\b[A-Za-z_]+\b)/g);
  return (
    <>
      {parts.map((p, i) => {
        let cls = "";
        if (/^"/.test(p)) cls = "text-code-string";
        else if (/^\d+$/.test(p)) cls = "text-code-number";
        else if (KEYWORDS.has(p)) cls = "text-code-keyword";
        else if (/^[A-Za-z_]+$/.test(p) && parts[i + 1]?.startsWith("(")) cls = "text-code-function";
        return cls ? (
          <span key={i} className={cls}>
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        );
      })}
      {commentAt >= 0 && <span className="text-code-muted italic">{line.slice(commentAt)}</span>}
    </>
  );
}
