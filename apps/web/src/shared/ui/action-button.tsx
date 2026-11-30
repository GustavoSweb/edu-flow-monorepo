"use client";

import { useState, type ReactNode } from "react";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { Button } from "./button";

type Props = {
  /** Rota da API chamada com POST (no modo de exemplo, só espera um pouco). */
  endpoint: string;
  children: ReactNode;
  doneLabel: ReactNode;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
  /** Pergunta de confirmação antes de ações difíceis de desfazer. */
  confirm?: string;
};

/** Botão de ação simples (reenviar recibo, despublicar…): chama a API e mostra o resultado no próprio botão. */
export function ActionButton({ endpoint, children, doneLabel, variant = "secondary", size = "md", confirm }: Props) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  return (
    <Button
      variant={variant}
      size={size}
      disabled={state === "busy" || state === "done"}
      onClick={async () => {
        if (confirm && !window.confirm(confirm)) return;
        setState("busy");
        try {
          if (env.useMocks) await delay(500);
          else await http(endpoint, { method: "POST" });
          setState("done");
        } catch {
          setState("error");
        }
      }}
    >
      <span aria-live="polite">{state === "busy" ? "Aguarde…" : state === "done" ? doneLabel : state === "error" ? "Tentar de novo" : children}</span>
    </Button>
  );
}
