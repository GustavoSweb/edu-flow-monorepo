"use client";

import { useState } from "react";
import { CodeBlock, QuestionTag, type Question } from "@/entities/question";
import { delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { cn } from "@/shared/lib";
import { Button, ButtonLink, IconCheck, IconX } from "@/shared/ui";

async function sendAnswer(questionId: string, letter: string) {
  if (env.useMocks) return delay(250);
  await http(`/questions/${questionId}/answers`, { method: "POST", body: JSON.stringify({ letter }) });
}

/** T17: o aluno marca, confirma e vê o comentário. A alternativa certa só aparece depois de responder. */
export function AnswerQuestion({ question, nextHref, onAnswered }: { question: Question; nextHref: string; onAnswered?: (right: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const right = picked === question.correct;

  const confirm = async () => {
    if (!picked) return;
    await sendAnswer(question.id, picked);
    setAnswered(true);
    onAnswered?.(picked === question.correct);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        <QuestionTag tone="action">
          {question.board} · {question.year}
        </QuestionTag>
        <QuestionTag>{question.role}</QuestionTag>
        <QuestionTag>{question.discipline}</QuestionTag>
        <QuestionTag>{question.id}</QuestionTag>
      </div>
      <h1 className="text-xl leading-relaxed font-semibold">{question.statement}</h1>
      {question.code && <CodeBlock code={question.code} />}

      <fieldset className="flex flex-col gap-3" disabled={answered}>
        <legend className="sr-only">Alternativas</legend>
        {question.options.map((o) => {
          const isPicked = picked === o.letter;
          const isCorrect = answered && o.letter === question.correct;
          const isWrong = answered && isPicked && !right;
          return (
            <label
              key={o.letter}
              className={cn(
                "flex cursor-pointer items-center gap-4 rounded-md border bg-surface px-4 py-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus",
                isCorrect ? "border-success bg-success-soft" : isWrong ? "border-error bg-error-soft" : isPicked ? "border-action ring-1 ring-action" : "border-border hover:border-border-strong",
                answered && "cursor-default",
              )}
            >
              <input type="radio" name="alternativa" value={o.letter} checked={isPicked} onChange={() => setPicked(o.letter)} className="sr-only" />
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-full border-2 font-mono text-sm font-semibold",
                  isCorrect ? "border-success bg-success text-white" : isWrong ? "border-error bg-error text-white" : isPicked ? "border-action bg-action text-white" : "border-line",
                )}
              >
                {o.letter}
              </span>
              <span className="flex-1">{o.text}</span>
              {isCorrect && <span className="font-mono text-xs font-semibold tracking-[0.1em] text-success uppercase">Correta</span>}
              {isWrong && <span className="font-mono text-xs font-semibold tracking-[0.1em] text-error uppercase">Sua resposta</span>}
            </label>
          );
        })}
      </fieldset>

      {!answered ? (
        <Button size="lg" className="self-start" disabled={!picked} onClick={confirm}>
          Responder
        </Button>
      ) : (
        <div
          role="status"
          className={cn("flex flex-col gap-3 rounded-lg border p-6", right ? "border-success/50 bg-success-soft" : "border-error/50 bg-error-soft")}
        >
          <p className={cn("flex items-center gap-2 font-display text-xl font-bold", right ? "text-success" : "text-error")}>
            <span className={cn("grid size-6 place-items-center rounded-full text-white", right ? "bg-success" : "bg-error")}>
              {right ? <IconCheck size={14} strokeWidth={3} /> : <IconX size={14} strokeWidth={3} />}
            </span>
            {right ? `Isso. Alternativa ${question.correct}.` : `Não foi dessa vez. A correta é a ${question.correct}.`}
          </p>
          <p className="leading-relaxed">{question.comment}</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <ButtonLink href={nextHref}>Próxima questão</ButtonLink>
            {question.code && (
              <ButtonLink href="/meus-cursos/estruturas-de-dados-analista-ti/aula/ed-3-3" variant="secondary">
                Rodar o código no sandbox
              </ButtonLink>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
