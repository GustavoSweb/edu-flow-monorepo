"use server";

import type { Role } from "@eduflow/contracts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { homeFor, SESSION_COOKIE } from "@/entities/session";
import { env } from "@/shared/config";

/** Abre a sessão de exemplo e leva o usuário para a tela do perfil (ou para onde ele estava indo). */
export async function startSession(role: Role, next?: string | null) {
  if (env.useMocks) {
    (await cookies()).set(SESSION_COOKIE, role, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  }
  const base = "https://eduflow.local";
  const safeNext = typeof next === "string" && next.startsWith("/") && !next.startsWith("//")
    && URL.parse(next, base)?.origin === base;
  redirect(safeNext ? next : env.useMocks ? homeFor(role) : "/minha-conta");
}

/** Perfil de exemplo a partir do e-mail digitado (só no modo de dados de exemplo). */
export async function roleForEmail(email: string): Promise<Role> {
  if (email.startsWith("admin")) return "ADMIN";
  if (email.startsWith("ana") || email.includes("instrutor")) return "INSTRUCTOR";
  return "STUDENT";
}
