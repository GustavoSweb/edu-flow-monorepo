"use server";

import type { Role } from "@eduflow/contracts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { homeFor, SESSION_COOKIE } from "@/entities/session";

/** Abre a sessão de exemplo e leva o usuário para a tela do perfil (ou para onde ele estava indo). */
export async function startSession(role: Role, next?: string | null) {
  (await cookies()).set(SESSION_COOKIE, role, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : homeFor(role));
}

/** Perfil de exemplo a partir do e-mail digitado (só no modo de dados de exemplo). */
export async function roleForEmail(email: string): Promise<Role> {
  if (email.startsWith("admin")) return "ADMIN";
  if (email.startsWith("ana") || email.includes("instrutor")) return "INSTRUCTOR";
  return "STUDENT";
}
