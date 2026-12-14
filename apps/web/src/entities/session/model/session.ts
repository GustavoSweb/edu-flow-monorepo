import type { Role, SessionUser } from "@eduflow/contracts";

/**
 * Cookie lido pelo proxy para decidir o acesso por perfil.
 * A API valida o JWT da sessão real. No modo de exemplo, o cookie contém o perfil.
 */
export { SESSION_COOKIE } from "@/shared/config";
export const REFRESH_COOKIE = "ef_refresh";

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
  return role === "ADMIN" ? "/admin" : role === "INSTRUCTOR" ? "/instrutor" : "/cursos";
}

/** Regras de acesso por prefixo de rota (RN de perfis). */
export const PROTECTED: { prefix: string; roles: Role[] }[] = [
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/instrutor", roles: ["INSTRUCTOR", "ADMIN"] },
  { prefix: "/minha-conta/privacidade", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/notificacoes", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/meus-cursos", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/questoes", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/desempenho", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/certificados", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/pedidos", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
  { prefix: "/quero-ser-instrutor/status", roles: ["STUDENT", "INSTRUCTOR"] },
  { prefix: "/quero-ser-instrutor", roles: ["STUDENT"] },
  { prefix: "/checkout", roles: ["STUDENT", "INSTRUCTOR", "ADMIN"] },
];
