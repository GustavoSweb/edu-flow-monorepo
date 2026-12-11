"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiRequestError, http } from "@/shared/api";
import { Alert, Button } from "@/shared/ui";

export function VerifyEmailPage() {
  const [status, setStatus] = useState<"ready" | "pending" | "verified">("ready");
  const [error, setError] = useState<string | null>(null);

  async function confirmEmail() {
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (!token) {
      setError("Abra o link completo enviado ao seu e-mail.");
      return;
    }
    setStatus("pending");
    setError(null);
    try {
      await http("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) });
      window.history.replaceState(null, "", window.location.pathname);
      setStatus("verified");
    } catch (failure) {
      setError(failure instanceof ApiRequestError ? failure.message : "Não foi possível confirmar seu e-mail.");
      setStatus("ready");
    }
  }

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 px-6 py-16">
      <h1 className="text-3xl font-bold">Confirmação de e-mail</h1>
      {error && <Alert tone="error" title={error} />}
      {status === "verified" ? (
        <>
          <Alert tone="success" title="E-mail confirmado." />
          <Link href="/entrar" className="text-link underline">Entrar no EduFlow</Link>
        </>
      ) : (
        <Button onClick={confirmEmail} disabled={status === "pending"}>Confirmar meu e-mail</Button>
      )}
    </main>
  );
}
