import type { Metadata } from "next";
import Link from "next/link";
import { RecoverPasswordForm } from "@/features/recover-password";
import { AuthShell } from "@/widgets/auth-shell";

export const metadata: Metadata = { title: "Recuperar senha · EduFlow" };

export function RecoverPasswordPage() {
  return (
    <AuthShell
      headline={
        <>
          Acontece. <span className="text-accent">Vamos te ajudar a voltar.</span>
        </>
      }
      points={["Informe seu e-mail", "Abra o link que enviamos", "Crie uma nova senha"]}
    >
      <Link href="/entrar" className="text-sm font-semibold text-link no-underline hover:underline">
        ← Voltar para entrar
      </Link>
      <h1 className="mt-6 font-display text-3xl font-bold">Recuperar senha</h1>
      <p className="mt-2 mb-8 text-muted">Digite o e-mail da sua conta. Vamos enviar um link para você criar uma nova senha.</p>
      <RecoverPasswordForm />
    </AuthShell>
  );
}
