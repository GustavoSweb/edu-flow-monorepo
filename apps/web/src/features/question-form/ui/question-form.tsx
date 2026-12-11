"use client";

import { EXAM_BOARDS, QuestionCreateSchema } from "@eduflow/contracts";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { cn } from "@/shared/lib";
import { Alert, Button, ButtonLink, Card, PageHeader, SelectField, TextareaField, TextField } from "@/shared/ui";

const LETTERS = ["A", "B", "C", "D", "E"] as const;
const SAMPLE = [
  "Fazem dois anos que o concurso foi anunciado.",
  "Haviam muitas vagas abertas.",
  "Existem candidatos que estudam há meses.",
  "Houveram várias inscrições no último dia.",
  "Deve haver candidatos que já estudaram o edital.",
];

async function save(body: unknown) {
  if (env.useMocks) return delay(500);
  await http("/questions", { method: "POST", body: JSON.stringify(body) });
}

/** T35a: cadastro de questão de prova pública, com gabarito marcado e comentário. */
export function QuestionForm({ returnHref = "/admin/questoes" }: { returnHref?: string }) {
  const router = useRouter();
  const [options, setOptions] = useState<string[]>(env.useMocks ? SAMPLE : LETTERS.map(() => ""));
  const [correct, setCorrect] = useState<(typeof LETTERS)[number] | null>(env.useMocks ? "C" : null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const errs: string[] = [];
    if ((data.statement ?? "").trim().length < 10) errs.push("Escreva o enunciado.");
    if (options.some((o) => !o.trim())) errs.push("Preencha as cinco alternativas.");
    if ((data.comment ?? "").trim().length < 10) errs.push("Escreva o comentário que aparece depois da resposta.");
    if (!correct) errs.push("Marque a alternativa correta.");
    const result = QuestionCreateSchema.safeParse({ ...data, options, correctIndex: correct ? LETTERS.indexOf(correct) : -1, explanation: data.comment });
    if (!env.useMocks && !result.success && errs.length === 0) {
      const messages: Record<string, string> = {
        board: "Informe a banca.", organ: "Informe o órgão.", discipline: "Informe a disciplina.",
        sourceUrl: "Informe um link válido para a prova oficial.", year: "Informe o ano da prova.",
      };
      for (const issue of result.error.issues) errs.push(messages[String(issue.path[0])] ?? (issue.path.length ? "Revise o tamanho dos campos." : issue.message));
    }
    setErrors([...new Set(errs)]);
    if (errs.length) return;
    setBusy(true);
    try {
      await save(result.data);
      router.push(`${returnHref}?salva=1`);
      router.refresh();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Não foi possível salvar a questão."]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Nova questão"
        title="Cadastrar questão"
        actions={
          <>
            <ButtonLink href={returnHref} variant="secondary">
              Cancelar
            </ButtonLink>
            <Button type="submit" disabled={busy}>
              {busy ? "Salvando…" : "Salvar questão"}
            </Button>
          </>
        }
      />
      {errors.length > 0 && (
        <Alert tone="error" title="Revise a questão.">
          <ul className="list-disc pl-5">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Alert>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
        <Card className="flex flex-col gap-5 p-6 sm:p-7">
          <TextareaField label="Enunciado" name="statement" rows={3} maxLength={8000} defaultValue={env.useMocks ? "Assinale a alternativa em que a concordância verbal está de acordo com a norma-padrão." : ""} />
          {!env.useMocks && <TextareaField label="Trecho de código (opcional)" name="code" rows={3} maxLength={8000} />}
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold">Alternativas · marque a correta</legend>
            {LETTERS.map((l, i) => {
              const isCorrect = correct === l;
              return (
                <div key={l} className={cn("flex items-center gap-3 rounded-md border bg-surface px-3 py-2", isCorrect ? "border-success bg-success-soft ring-1 ring-success" : "border-border")}>
                  <button
                    type="button"
                    onClick={() => setCorrect(l)}
                    aria-pressed={isCorrect}
                    aria-label={`Marcar ${l} como correta`}
                    className={cn("grid size-8 shrink-0 place-items-center rounded-full border-2 font-mono text-xs font-semibold", isCorrect ? "border-success bg-success text-white" : "border-line")}
                  >
                    {l}
                  </button>
                  <label className="sr-only" htmlFor={`alt-${l}`}>
                    Alternativa {l}
                  </label>
                  <input
                    id={`alt-${l}`}
                    value={options[i]}
                    maxLength={2000}
                    onChange={(e) => setOptions((os) => os.map((o, j) => (j === i ? e.target.value : o)))}
                    className="flex-1 bg-transparent py-1.5 text-[15px] outline-none"
                  />
                  {isCorrect && <span className="rounded-full bg-success px-2.5 py-1 font-mono text-[10px] font-bold tracking-[0.1em] text-white uppercase">Gabarito</span>}
                </div>
              );
            })}
          </fieldset>
          <TextareaField
            label="Comentário (aparece após responder)"
            name="comment"
            rows={3}
            maxLength={6000}
            defaultValue={env.useMocks ? "“Haver” no sentido de existir é impessoal; “existir” concorda com o sujeito. Por isso, a C está correta." : ""}
          />
        </Card>
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-4 p-6">
            <h2 className="font-semibold">Classificação</h2>
            {!env.useMocks ? <>
              <TextField label="Banca" name="board" maxLength={60} required />
              <TextField label="Órgão" name="organ" maxLength={80} required />
              <TextField label="Cargo" name="role" maxLength={120} />
              <TextField label="Disciplina" name="discipline" maxLength={80} required />
              <TextField label="Assunto" name="topic" maxLength={120} />
              <TextField label="Ano" name="year" type="number" min={1900} max={2100} required />
              <TextField label="Link da prova oficial" name="sourceUrl" type="url" required />
            </> : <>
            <SelectField label="Banca" name="board" defaultValue="Vunesp">
              {EXAM_BOARDS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </SelectField>
            <SelectField label="Órgão" name="organ" defaultValue="TJ-SP">
              {["TJ-SP", "TJ-RJ", "TRT-2", "STJ", "Banco do Brasil", "Polícia Federal"].map((o) => (
                <option key={o}>{o}</option>
              ))}
            </SelectField>
            <SelectField label="Cargo" name="role" defaultValue="Escrevente Técnico Judiciário">
              {["Escrevente Técnico Judiciário", "Analista Judiciário", "Técnico Judiciário", "Escriturário", "Agente"].map((o) => (
                <option key={o}>{o}</option>
              ))}
            </SelectField>
            <SelectField label="Disciplina" name="discipline" defaultValue="Língua Portuguesa">
              {["Língua Portuguesa", "Raciocínio lógico", "Direito Constitucional", "Direito Processual Civil", "Estruturas de dados"].map((o) => (
                <option key={o}>{o}</option>
              ))}
            </SelectField>
            <SelectField label="Assunto" name="topic" defaultValue="Concordância verbal">
              {["Concordância verbal", "Crase", "Pontuação", "Pronomes"].map((o) => (
                <option key={o}>{o}</option>
              ))}
            </SelectField>
            <SelectField label="Ano" name="year" defaultValue="2025">
              {[2025, 2024, 2023, 2022, 2021].map((y) => (
                <option key={y}>{y}</option>
              ))}
            </SelectField>
            </>}
          </Card>
          <Alert tone="info" title="Fonte pública">
            Use apenas questões de provas oficiais já publicadas pelos órgãos (restrição 1.8.2 do projeto).
          </Alert>
        </div>
      </div>
    </form>
  );
}
