import type { Role, SessionUser } from "@eduflow/contracts";

/**
 * Cookie lido pelo proxy para decidir o acesso por perfil.
 * Com a API real, o NestJS grava um JWT httpOnly e o proxy lê o perfil das claims;
 * no modo de dados de exemplo o valor do cookie é o próprio perfil.
 */
export const SESSION_COOKIE = "ef_session";

export type AppUser = SessionUser & { initials: string; firstName: string };

export const MOCK_USERS: Record<Role, AppUser> = {
  STUDENT: { id: "u-1", name: "Maria Clara Souza", firstName: "Maria", initials: "MC", email: "maria@email.com", role: "STUDENT" },
  INSTRUCTOR: { id: "u-2", name: "Ana Ribeiro", firstName: "Ana", initials: "AR", email: "ana.ribeiro@email.com", role: "INSTRUCTOR" },
  ADMIN: { id: "u-4", name: "Gustavo Rodrigues", firstName: "Gustavo", initials: "GR", email: "admin@eduflow.app.br", role: "ADMIN" },
};

export function isRole(value: string | undefined): value is Role {
  return value === "STUDENT" || value === "INSTRUCTOR" || value === "ADMIN";
}

/** Tela inicial de cada perfil depois de entrar. */
export function homeFor(role: Role) {
  return role === "ADMIN" ? "/admin" : role === "INSTRUCTOR" ? "/instrutor" : "/meus-cursos";
}

/** Regras de acesso por prefixo de rota (RN de perfis). */
export const PROTECTED: { prefix: string; roles: Role[] }[] = [
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/instrutor", roles: ["INSTRUCTOR", "ADMIN"] },
  { prefix: "/meus-cursos", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/questoes", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/desempenho", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/certificados", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/pedidos", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/quero-ser-instrutor", roles: ["STUDENT"] },
  { prefix: "/checkout", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
];
