"use client";

import { useMemo, useState } from "react";
import { QuestionTag, type Question } from "@/entities/question";
import { ButtonLink, Card, Chip, SelectField, StatusPill } from "@/shared/ui";

type Status = "todas" | "nao-respondidas" | "erradas" | "favoritas";
const STATUS: { id: Status; label: string }[] = [
  { id: "todas", label: "Todas" },
  { id: "nao-respondidas", label: "Não respondidas" },
  { id: "erradas", label: "Que errei" },
  { id: "favoritas", label: "Favoritas" },
];

const uniq = (xs: string[]) => [...new Set(xs)].sort();

/** T16: filtros por banca, órgão, cargo, disciplina e ano, mais o status do aluno em cada questão. */
export function QuestionBank({ questions, total }: { questions: Question[]; total: number }) {
  const [filters, setFilters] = useState({ board: "Vunesp", organ: "TJ-SP", role: "Escrevente", discipline: "Língua Portuguesa", year: "2021-2025" });
  const [status, setStatus] = useState<Status>("todas");

  const shown = useMemo(
    () =>
      questions.filter(
        (q) =>
          (!filters.board || q.board === filters.board) &&
          (!filters.organ || q.organ === filters.organ) &&
          (!filters.discipline || q.discipline === filters.discipline) &&
          (status === "todas" || (status === "nao-respondidas" && !q.lastResult) || (status === "erradas" && q.lastResult === "wrong")),
      ),
    [questions, filters, status],
  );

  const set = (k: keyof typeof filters) => (e: React.ChangeEvent<HTMLSelectElement>) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const options = (xs: string[], all: string) => [
    <option key="" value="">
      {all}
    </option>,
    ...xs.map((x) => (
      <option key={x} value={x}>
        {x}
      </option>
    )),
  ];

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <SelectField label="Banca" value={filters.board} onChange={set("board")}>
            {options(uniq(questions.map((q) => q.board)), "Todas")}
          </SelectField>
          <SelectField label="Órgão" value={filters.organ} onChange={set("organ")}>
            {options(uniq(questions.map((q) => q.organ)), "Todos")}
          </SelectField>
          <SelectField label="Cargo" value={filters.role} onChange={set("role")}>
            {options(uniq(questions.map((q) => q.role)), "Todos")}
          </SelectField>
          <SelectField label="Disciplina" value={filters.discipline} onChange={set("discipline")}>
            {options(uniq(questions.map((q) => q.discipline)), "Todas")}
          </SelectField>
          <SelectField label="Ano" value={filters.year} onChange={set("year")}>
            <option>2021-2025</option>
            <option>2016-2020</option>
          </SelectField>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Situação">
            {STATUS.map((s) => (
              <Chip key={s.id} active={status === s.id} onClick={() => setStatus(s.id)}>
                {s.label}
              </Chip>
            ))}
          </div>
          <p className="text-sm text-muted" aria-live="polite">
            {shown.length === questions.length ? total.toLocaleString("pt-BR") : shown.length} questões encontradas
          </p>
        </div>
      </Card>

      <ul className="flex flex-col gap-4">
        {shown.map((q) => (
          <li key={q.id}>
            <Card className="flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <QuestionTag>
                  {q.board} · {q.year} · {q.organ}
                </QuestionTag>
                <span className="rounded-full bg-sunken px-3 py-1 text-xs font-medium text-muted">{q.topic}</span>
                {q.lastResult === "wrong" && <StatusPill tone="error">Você errou</StatusPill>}
                {q.lastResult === "right" && <StatusPill tone="success">Você acertou</StatusPill>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="flex-1">{q.statement}</p>
                <ButtonLink href={`/questoes/resolver?q=${q.id}`} size="sm" variant={q.lastResult ? "secondary" : "primary"}>
                  {q.lastResult ? "Refazer" : "Responder"}
                </ButtonLink>
              </div>
            </Card>
          </li>
        ))}
        {shown.length === 0 && <p className="py-10 text-center text-muted">Nenhuma questão com esses filtros. Tente outra combinação.</p>}
      </ul>
    </div>
  );
}
