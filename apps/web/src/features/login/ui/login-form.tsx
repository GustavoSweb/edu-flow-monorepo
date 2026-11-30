"use client";

import { LoginSchema, type LoginDto, type Role, type SessionUser } from "@eduflow/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { ApiRequestError, delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { Alert, Button, Checkbox, Field } from "@/shared/ui";
import { roleForEmail, startSession } from "../api/start-session";

async function login(dto: LoginDto): Promise<Role> {
  if (env.useMocks) {
    await delay(400);
    return roleForEmail(dto.email);
  }
  const user = await http<SessionUser>("/auth/login", { method: "POST", body: JSON.stringify(dto) });
  return user.role;
}

const DEMO: { role: Role; label: string }[] = [
  { role: "STUDENT", label: "Aluno" },
  { role: "INSTRUCTOR", label: "Instrutor" },
  { role: "ADMIN", label: "Admin" },
];

export function LoginForm() {
  const next = useSearchParams().get("next");
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginDto>({ resolver: zodResolver(LoginSchema), defaultValues: { email: "", password: "", remember: true } });

  const onSubmit = handleSubmit(async (dto) => {
    setServerError(null);
    let role: Role;
    try {
      role = await login(dto);
    } catch (e) {
      setServerError(e instanceof ApiRequestError ? e.message : "E-mail ou senha incorretos.");
      return;
    }
    startTransition(() => startSession(role, next));
  });

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {serverError && <Alert tone="error" title={serverError} />}
        <Field label="E-mail" type="email" autoComplete="email" placeholder="voce@email.com" error={errors.email?.message} {...register("email")} />
        <Field
          label="Senha"
          type="password"
          autoComplete="current-password"
          placeholder="Sua senha"
          error={errors.password?.message}
          labelAside={
            <Link href="/recuperar-senha" className="text-sm font-medium text-link underline underline-offset-2">
              Esqueci a senha
            </Link>
          }
          {...register("password")}
        />
        <Checkbox label="Manter conectado neste dispositivo" {...register("remember")} />
        <Button type="submit" size="lg" block disabled={isSubmitting || pending}>
          {isSubmitting || pending ? "Entrando…" : "Entrar"}
        </Button>
      </form>

      {env.useMocks && (
        <div className="rounded-md border border-dashed border-border-strong p-4">
          <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Dados de exemplo · entrar como</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {DEMO.map((d) => (
              <Button key={d.role} variant="secondary" size="sm" disabled={pending} onClick={() => startTransition(() => startSession(d.role, next))}>
                {d.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
