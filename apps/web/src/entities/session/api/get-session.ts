import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/shared/config";
import { isRole, MOCK_USERS, SESSION_COOKIE, type AppUser } from "../model/session";
import { getRemoteSession } from "./remote-session";

/** Usuário da sessão atual (componentes de servidor). */
export async function getSession(): Promise<AppUser | null> {
  const jar = await cookies();
  const value = jar.get(SESSION_COOKIE)?.value;
  if (!env.useMocks) {
    if (!value) return null;
    const user = await getRemoteSession(`${SESSION_COOKIE}=${value}`);
    if (!user) return null;
    const names = user.name.split(/\s+/);
    return { ...user, firstName: names[0] ?? user.name, initials: names.slice(0, 2).map((name) => name[0]).join("").toUpperCase() };
  }
  return isRole(value) ? MOCK_USERS[value] : null;
}

export async function requireSession(): Promise<AppUser> {
  const user = await getSession();
  if (!user) redirect("/entrar");
  return user;
}
