"use client";

import type { AdminUserDto } from "@eduflow/contracts";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ROLE_LABEL } from "@/entities/user";
import { http } from "@/shared/api";
import { Button, SelectField } from "@/shared/ui";

export function AdminUserActions({ user, ownAccount }: { user: AdminUserDto; ownAccount: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  if (ownAccount) return <span className="text-sm text-muted">Sua conta</span>;

  async function update(action: "role" | "block" | "activate", role?: FormDataEntryValue | null) {
    if (action === "block" && !window.confirm(`Bloquear a conta de ${user.name} e encerrar suas sessões?`)) return;
    if (action === "role" && role === "ADMIN" && user.role !== "ADMIN" && !window.confirm(`Conceder acesso administrativo a ${user.name}?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await http(`/admin/users/${user.id}/${action}`, {
        method: "PATCH", body: JSON.stringify(action === "role" ? { role } : {}),
      });
      setEditing(false);
      setNotice(action === "role" ? "Perfil atualizado." : action === "block" ? "Conta bloqueada." : "Conta reativada.");
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível atualizar a conta.");
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void update("role", new FormData(event.currentTarget).get("role"));
  }

  return <div className="grid gap-2">
    {editing ? <form onSubmit={save} className="flex flex-wrap items-end gap-2">
      <SelectField label={`Perfil de ${user.name}`} name="role" defaultValue={user.role} disabled={busy}>
        {Object.entries(ROLE_LABEL).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
      </SelectField>
      <Button type="submit" size="sm" disabled={busy}>Salvar perfil</Button>
      <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setEditing(false)}>Cancelar</Button>
    </form> : <div className="flex flex-wrap gap-2">
      {user.blockedAt
        ? <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void update("activate")}>Reativar</Button>
        : <>
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setEditing(true)}>Alterar perfil</Button>
            {user.role !== "ADMIN" && <Button type="button" size="sm" variant="danger" disabled={busy} onClick={() => void update("block")}>Bloquear</Button>}
          </>}
    </div>}
    {error && <p role="alert" className="text-sm text-error">{error}</p>}
    {notice && <p role="status" className="text-sm text-success">{notice}</p>}
  </div>;
}

export function ReceiptButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  async function resend() {
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const { queued } = await http<{ queued: boolean }>(`/admin/orders/${id}/receipt`, { method: "POST" });
      setMessage(queued ? "Comprovante na fila de envio." : "O comprovante foi reenviado há menos de um minuto.");
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Não foi possível reenviar o comprovante.");
    } finally {
      setBusy(false);
    }
  }
  return <div className="grid gap-2">
    <Button type="button" variant="secondary" disabled={busy} onClick={() => void resend()}>Reenviar comprovante</Button>
    {message && <p role={failed ? "alert" : "status"} className={failed ? "text-sm text-error" : "text-sm text-muted"}>{message}</p>}
  </div>;
}
