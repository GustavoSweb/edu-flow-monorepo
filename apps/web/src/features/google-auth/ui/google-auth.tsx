"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { http } from "@/shared/api";
import { env } from "@/shared/config";
import { Alert, Button } from "@/shared/ui";

const errors: Record<string, string> = {
  unavailable: "O login com Google está temporariamente indisponível.",
  failed: "Não foi possível continuar com Google. Tente novamente.",
  cancelled: "O acesso pelo Google foi cancelado.",
  terms: "Aceite os termos para criar sua conta.",
  existing: "Já existe uma conta com esse e-mail. Entre com sua senha e conecte o Google em Privacidade e dados pessoais.",
  signup_required: "Ainda não encontramos uma conta conectada a esse Google.",
  blocked: "Esta conta foi bloqueada pela administração.",
  deletion_failed: "Não foi possível confirmar sua identidade. Selecione a conta Google vinculada à EduFlow.",
  link_failed: "Não foi possível vincular essa conta Google. Use o mesmo e-mail verificado na EduFlow.",
};

export function GoogleAuth({ intent }: { intent: "login" | "signup" | "link" | "delete" }) {
  const params = useSearchParams();
  const result = params.get("google");
  const next = params.get("next");
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (env.useMocks) return;
    const request = new AbortController();
    void http<{ enabled: boolean }>("/auth/google/status", { cache: "no-store", signal: request.signal })
      .then(({ enabled: available }) => { if (!request.signal.aborted) setEnabled(available); })
      .catch(() => undefined);
    return () => request.abort();
  }, []);

  const visibleResult = intent === "link" && result?.startsWith("deletion_") ? null : result;
  const message = visibleResult && Object.hasOwn(errors, visibleResult) ? errors[visibleResult] : null;
  const linked = intent === "link" && result === "linked";
  if (!enabled && !message && !linked) return null;

  return (
    <div className="grid gap-3">
      {message && <Alert tone="error" title={message}>
        {result === "signup_required" && <Link href="/cadastro" className="font-semibold underline">Criar conta</Link>}
      </Alert>}
      {linked && <Alert tone="success" title="Conta Google conectada." />}
      {enabled && <form action="/api/auth/google/start" method="post" className="grid gap-3">
        <input type="hidden" name="intent" value={intent} />
        {intent === "login" && next && next.length <= 2048 && <input type="hidden" name="next" value={next} />}
        {intent === "delete" && <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="acceptTerms" required className="mt-1 size-4 accent-action" /> Quero solicitar a exclusão da minha conta.</label>}
        {intent === "signup" && (
          <label className="flex items-start gap-2 text-sm text-muted">
            <input type="checkbox" name="acceptTerms" required className="mt-1 size-4 shrink-0 accent-action" />
            <span>Li e aceito os <Link href="/termos" className="text-link underline">Termos de uso</Link> e a{" "}
              <Link href="/privacidade" className="text-link underline">Política de privacidade</Link> para criar minha conta com Google.</span>
          </label>
        )}
        <Button type="submit" variant="secondary" size="lg" block>
          <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5 shrink-0">
            <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15z" />
            <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.2 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44z" />
            <path fill="#FBBC05" d="M12.6 27.5a12 12 0 0 1 0-7v-5.3H5.8a20 20 0 0 0 0 17.6z" />
            <path fill="#EA4335" d="M24 12.1c3 0 5.7 1 7.8 3.1l5.8-5.8A19.3 19.3 0 0 0 24 4 20 20 0 0 0 5.8 15.2l6.8 5.3c1.6-4.9 6.1-8.4 11.4-8.4z" />
          </svg>
          {intent === "link" ? "Conectar conta Google" : intent === "delete" ? "Confirmar identidade com Google" : "Continuar com Google"}
        </Button>
      </form>}
    </div>
  );
}
