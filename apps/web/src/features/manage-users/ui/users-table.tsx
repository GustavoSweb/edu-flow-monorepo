"use client";

import type { Role } from "@eduflow/contracts";
import { useMemo, useState } from "react";
import { ROLE_LABEL, type ManagedUser } from "@/entities/user";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { cn } from "@/shared/lib";
import { Alert, Chip, DataTable, IconSearch, StatusPill, Td, Th, inputClass } from "@/shared/ui";

const FILTERS: { id: Role | "ALL"; label: string }[] = [
  { id: "ALL", label: "Todos" },
  { id: "STUDENT", label: "Alunos" },
  { id: "INSTRUCTOR", label: "Instrutores" },
  { id: "ADMIN", label: "Admins" },
];

async function call(path: string, body?: unknown) {
  if (env.useMocks) return delay(300);
  await http(path, { method: "PATCH", body: JSON.stringify(body ?? {}) });
}

/** T31: busca, filtro por perfil, alterar perfil e bloquear/reativar contas. */
export function UsersTable({ initial }: { initial: ManagedUser[] }) {
  const [users, setUsers] = useState(initial);
  const [filter, setFilter] = useState<Role | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ title: string; text: string } | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => (filter === "ALL" || u.role === filter) && (!q || u.name.toLowerCase().includes(q) || u.email.includes(q)));
  }, [users, filter, query]);

  const setActive = async (u: ManagedUser, active: boolean) => {
    if (!active && !window.confirm(`Bloquear ${u.name}? A pessoa não consegue mais entrar até ser reativada.`)) return;
    await call(`/admin/users/${u.id}/${active ? "activate" : "block"}`);
    setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, active } : x)));
    setNotice(
      active
        ? { title: "Conta reativada.", text: `${u.name} já pode entrar de novo.` }
        : { title: "Conta desativada.", text: `${u.name} não consegue mais entrar. Você pode reativar a conta a qualquer momento.` },
    );
  };

  const changeRole = async (u: ManagedUser, role: Role) => {
    await call(`/admin/users/${u.id}/role`, { role });
    setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, role } : x)));
    setEditing(null);
    setNotice({ title: "Perfil alterado.", text: `${u.name} agora é ${ROLE_LABEL[role].toLowerCase()}.` });
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Buscar por nome ou e-mail</span>
          <IconSearch className="pointer-events-none absolute inset-y-0 left-4 my-auto text-muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome ou e-mail" className={cn(inputClass, "border-border-strong py-2.5 pl-12")} />
        </label>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por perfil">
          {FILTERS.map((f) => (
            <Chip key={f.id} active={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </Chip>
          ))}
        </div>
      </div>
      <DataTable>
        <thead>
          <tr>
            <Th>Nome</Th>
            <Th>Perfil</Th>
            <Th>Status</Th>
            <Th>Criado em</Th>
            <Th>
              <span className="sr-only">Ações</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {shown.map((u) => (
            <tr key={u.id}>
              <Td>
                <p className="font-semibold">{u.name}</p>
                <p className="text-xs text-muted">{u.email}</p>
              </Td>
              <Td>
                {editing === u.id ? (
                  <select
                    aria-label={`Perfil de ${u.name}`}
                    defaultValue={u.role}
                    autoFocus
                    onChange={(e) => changeRole(u, e.target.value as Role)}
                    onBlur={() => setEditing(null)}
                    className="rounded-md border border-border-strong bg-surface px-2 py-1 text-sm"
                  >
                    {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="rounded-full bg-sunken px-3 py-1 font-mono text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{ROLE_LABEL[u.role]}</span>
                )}
              </Td>
              <Td>
                <StatusPill tone={u.active ? "success" : "error"}>{u.active ? "Ativa" : "Desativada"}</StatusPill>
              </Td>
              <Td>{u.createdAt}</Td>
              <Td className="whitespace-nowrap">
                <span className="flex gap-5 text-sm font-semibold">
                  {u.active ? (
                    <>
                      <button type="button" className="text-link hover:underline" onClick={() => setEditing(u.id)}>
                        Alterar perfil
                      </button>
                      {u.role !== "ADMIN" && (
                        <button type="button" className="text-link hover:underline" onClick={() => setActive(u, false)}>
                          Bloquear
                        </button>
                      )}
                    </>
                  ) : (
                    <button type="button" className="text-link hover:underline" onClick={() => setActive(u, true)}>
                      Reativar
                    </button>
                  )}
                </span>
              </Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      {notice && (
        <Alert tone="success" title={notice.title}>
          {notice.text}
        </Alert>
      )}
    </div>
  );
}
