import type { Role } from "@eduflow/contracts";
import { fromApi } from "@/shared/api";

export type ManagedUser = { id: string; name: string; email: string; role: Role; active: boolean; createdAt: string };

export const ROLE_LABEL: Record<Role, string> = { STUDENT: "Aluno", INSTRUCTOR: "Instrutor", ADMIN: "Admin" };

const MOCK_USERS: ManagedUser[] = [
  { id: "u-1", name: "Maria Clara Souza", email: "maria@email.com", role: "STUDENT", active: true, createdAt: "02/09/2026" },
  { id: "u-2", name: "Ana Ribeiro", email: "ana.ribeiro@email.com", role: "INSTRUCTOR", active: true, createdAt: "14/03/2026" },
  { id: "u-3", name: "Rafael Torres", email: "rafael.t@email.com", role: "STUDENT", active: true, createdAt: "21/07/2026" },
  { id: "u-4", name: "Gustavo Rodrigues", email: "admin@eduflow.app.br", role: "ADMIN", active: true, createdAt: "01/02/2026" },
  { id: "u-5", name: "Carlos Mendes", email: "carlos.m@email.com", role: "STUDENT", active: true, createdAt: "30/10/2026" },
];

export const getUsers = () => fromApi("/admin/users", () => MOCK_USERS);
