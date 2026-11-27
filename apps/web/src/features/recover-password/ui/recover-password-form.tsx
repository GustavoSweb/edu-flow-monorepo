"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { Alert, Button, Field } from "@/shared/ui";

const Schema = z.object({ email: z.email({ error: "Informe um e-mail válido." }).trim().toLowerCase() });
type Dto = z.infer<typeof Schema>;

async function requestReset(dto: Dto) {
  if (env.useMocks) return delay(500);
  await http("/auth/password/forgot", { method: "POST", body: JSON.stringify(dto) });
}

/** T04: sempre responde igual, exista ou não a conta (não revela e-mails cadastrados). */
export function RecoverPasswordForm() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Dto>({ resolver: zodResolver(Schema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit(async (dto) => {
    await requestReset(dto).catch(() => undefined);
    setSent(true);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {sent && (
        <Alert tone="success" title="Link enviado.">
          Se este e-mail tiver conta, enviamos um link para redefinir a senha. Ele vale por 30 minutos.
        </Alert>
      )}
      <Field label="E-mail" type="email" autoComplete="email" placeholder="voce@email.com" error={errors.email?.message} {...register("email")} />
      <Button type="submit" size="lg" block disabled={isSubmitting}>
        {isSubmitting ? "Enviando…" : sent ? "Enviar de novo" : "Enviar link"}
      </Button>
    </form>
  );
}
