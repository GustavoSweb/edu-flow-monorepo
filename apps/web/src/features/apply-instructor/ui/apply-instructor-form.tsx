"use client";

import { AREAS, EXAM_BOARDS } from "@eduflow/contracts";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { cn } from "@/shared/lib";
import { Alert, Button, Checkbox, IconUpload, SelectField, TextareaField, TextField } from "@/shared/ui";

type Errors = Partial<Record<"experience" | "link" | "sample" | "terms" | "boards", string>>;

async function submit(data: FormData) {
  if (env.useMocks) return delay(700);
  // O vídeo vai direto para o S3/MinIO por URL pré-assinada; aqui só o formulário.
  await http("/me/instructor-application", { method: "POST", body: JSON.stringify(Object.fromEntries(data)) });
}

/** T40: pedido de acesso de instrutor (experiência, link, aula de amostra e aceite dos termos). */
export function ApplyInstructorForm() {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [sample, setSample] = useState<{ name: string; size: string } | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const onFile = (file?: File) => {
    if (!file) return;
    if (!/^video\/(mp4|quicktime|webm)$/.test(file.type)) {
      setSampleError(`“${file.name}” não é um vídeo. Envie MP4, MOV ou WebM.`);
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setSampleError("O vídeo passa de 500 MB. Envie uma aula de até 10 minutos.");
      return;
    }
    setSampleError(null);
    setSample({ name: file.name, size: `${Math.round(file.size / 1024 / 1024)} MB` });
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next: Errors = {};
    if (String(data.get("experience") ?? "").trim().length < 40) next.experience = "Conte um pouco mais (pelo menos 40 caracteres).";
    if (!String(data.get("link") ?? "").trim()) next.link = "Informe um link de apresentação.";
    if (!sample) next.sample = "Envie uma aula de amostra de até 10 minutos.";
    if (!data.get("terms")) next.terms = "Aceite os Termos do instrutor para continuar.";
    if (!data.getAll("boards").length) next.boards = "Escolha pelo menos uma banca.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    await submit(data);
    router.push("/quero-ser-instrutor/status");
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Área principal" name="area" defaultValue="Tribunais">
          {AREAS.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </SelectField>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-semibold">Bancas que domina</legend>
          <div className="flex flex-wrap gap-2">
            {EXAM_BOARDS.map((b) => (
              <label key={b} className="cursor-pointer rounded-full border border-border-strong px-3 py-1.5 text-sm has-[:checked]:border-action has-[:checked]:bg-action has-[:checked]:text-on-action">
                <input type="checkbox" name="boards" value={b} defaultChecked={b === "Vunesp" || b === "FGV"} className="sr-only" />
                {b}
              </label>
            ))}
          </div>
          {errors.boards && <span className="text-sm text-error">{errors.boards}</span>}
        </fieldset>
      </div>
      <TextareaField
        label="Sua experiência"
        name="experience"
        placeholder="Ex.: aprovação em concursos, tempo de docência, turmas que já deu…"
        error={errors.experience}
      />
      <TextField label="Link de apresentação" name="link" placeholder="linkedin.com/in/seu-perfil" hint="LinkedIn, canal, site ou portfólio." error={errors.link} />
      <div className="flex flex-col gap-1.5">
        <label
          className={cn(
            "flex cursor-pointer items-center gap-4 rounded-md border-2 border-dashed bg-sunken p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus",
            errors.sample || sampleError ? "border-error" : "border-border-strong",
          )}
        >
          <span className="grid size-11 place-items-center rounded-md bg-action-soft text-action">
            <IconUpload />
          </span>
          <span>
            <span className="block font-semibold">Aula de amostra (até 10 min)</span>
            <span className="block text-sm text-muted">{sample ? `${sample.name} · ${sample.size} · pronto para enviar` : "Clique para escolher um vídeo MP4, MOV ou WebM"}</span>
          </span>
          <input type="file" accept="video/mp4,video/quicktime,video/webm" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {(sampleError || errors.sample) && <span className="text-sm text-error">{sampleError ?? errors.sample}</span>}
      </div>
      <Checkbox name="terms" label="Li e aceito os Termos do instrutor (comissão, repasse e qualidade do conteúdo)" error={errors.terms} />
      {Object.keys(errors).length > 0 && <Alert tone="error" title="Revise os campos destacados." />}
      <Button type="submit" className="self-start" disabled={busy}>
        {busy ? "Enviando…" : "Enviar solicitação"}
      </Button>
    </form>
  );
}
