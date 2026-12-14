import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GoogleAuth } from "@/features/google-auth";
import { RegisterForm } from "@/features/register";
import { AuthShell } from "@/widgets/auth-shell";

export const metadata: Metadata = { title: "Criar conta · EduFlow" };

export function RegisterPage() {
  return (
    <AuthShell
      headline="Comece a aprender com a EduFlow."
      points={["Cursos em diferentes áreas", "Estude no seu ritmo", "Progresso salvo a cada aula"]}
    >
      <h1 className="font-display text-3xl font-bold">Criar conta</h1>
      <p className="mt-2 mb-8 text-muted">Leva menos de um minuto. Grátis para começar.</p>
      <div className="grid gap-6">
        <Suspense><GoogleAuth intent="signup" /></Suspense>
        <RegisterForm />
      </div>
      <p className="mt-8 text-center text-sm text-muted">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-semibold text-link underline underline-offset-2">
          Entrar
        </Link>
      </p>
      <p className="mt-3 text-center text-xs text-muted">No cadastro por e-mail, enviaremos um link de confirmação.</p>
    </AuthShell>
  );
}
