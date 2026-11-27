import { cookies } from "next/headers";
import { isRole, MOCK_USERS, SESSION_COOKIE, type AppUser } from "../model/session";

/** Usuário da sessão atual (componentes de servidor). */
export async function getSession(): Promise<AppUser | null> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  return isRole(value) ? MOCK_USERS[value] : null;
}

/** Para telas protegidas: o proxy já barrou quem não entrou, então aqui sempre há usuário. */
export async function requireSession(): Promise<AppUser> {
  return (await getSession()) ?? MOCK_USERS.STUDENT;
}
