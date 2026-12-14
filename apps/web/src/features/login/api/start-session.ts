"use server";

import type { Role } from "@eduflow/contracts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { homeFor, SESSION_COOKIE } from "@/entities/session";
import { env } from "@/shared/config";

/** Encaminha o usuário ao destino solicitado ou à tela inicial do perfil. */
export async function startSession(role: Role, next?: string | null) {
  if (env.useMocks) {
    (await cookies()).set(SESSION_COOKIE, role, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  }
  const base = "https://eduflow.local";
  const safeNext = typeof next === "string" && next.startsWith("/") && !next.startsWith("//")
    && URL.parse(next, base)?.origin === base;
  redirect(safeNext ? next : homeFor(role));
}

/** Perfil de exemplo a partir do e-mail digitado (só no modo de dados de exemplo). */
export async function roleForEmail(email: string): Promise<Role> {
  if (email.startsWith("admin")) return "ADMIN";
  if (email.startsWith("ana") || email.includes("instrutor")) return "INSTRUCTOR";
  return "STUDENT";
}
