import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAssessment } from "@/entities/assessment";
import { getPracticeSession, getQuestion, getQuestions } from "@/entities/question";
import { AnswerQuestion } from "@/features/answer-question";
import { AssessmentPlayer } from "@/features/take-assessment";
import { env } from "@/shared/config";
import { cn } from "@/shared/lib";
import { Card, Container, Logo, ProgressBar } from "@/shared/ui";

export const metadata: Metadata = { title: "Resolver questões · EduFlow" };

type Props = { searchParams: Promise<{ q?: string; sessao?: string }> };

/** T17: modo foco, com a linha do bloco de 10 questões e o desempenho da sessão. */
export async function PracticePage({ searchParams }: Props) {
  const { q, sessao } = await searchParams;
  if (!env.useMocks) {
    if (typeof sessao !== "string") redirect("/questoes");
    const attempt = await getAssessment(sessao);
    if (!attempt) notFound();
    return <AssessmentPlayer key={attempt.id} initial={attempt} />;
  }
  const [session, all] = await Promise.all([getPracticeSession(), getQuestions()]);
  const question = await getQuestion(q ?? session.questionId);
  if (!question) notFound();

  const idx = all.findIndex((x) => x.id === question.id);
  const next = all[(idx + 1) % all.length];
  const position = session.history.length;

  return (
    <>
      <header className="border-b border-border bg-bg">
        <Container className="flex h-14 items-center gap-6">
          <Logo href="/meus-cursos" />
          <nav aria-label="Você está em" className="hidden text-sm text-muted sm:block">
            <Link href="/questoes" className="text-muted no-underline hover:underline">
              Banco de questões
            </Link>{" "}
            / <strong className="text-fg">{session.title}</strong>
          </nav>
          <p className="ml-auto flex items-center gap-2 font-mono text-sm" aria-label={`Tempo nesta questão: ${session.elapsed}`}>
            <span aria-hidden="true" className="size-2 rounded-full bg-action" /> {session.elapsed}
          </p>
        </Container>
      </header>
      <main id="conteudo" className="pb-20">
        <Container className="flex flex-col gap-8 py-6">
          <div className="flex flex-col gap-2">
            <ol className="flex items-center" aria-label={`Questão ${position + 1} de ${session.total}`}>
              {Array.from({ length: session.total }, (_, i) => {
                const h = session.history[i];
                return (
                  <li key={i} className="flex flex-1 items-center last:flex-none">
                    <span
                      className={cn(
                        "size-4 shrink-0 rounded-full border-2",
                        h === true && "border-success bg-success",
                        h === false && "border-error bg-error",
                        i === position && "size-[18px] border-[3px] border-line-done bg-surface",
                        h === undefined && i !== position && "border-line bg-surface",
                      )}
                    />
                    {i < session.total - 1 && <span className={cn("h-0.5 flex-1", i < position ? "bg-line-done" : "bg-line")} />}
                  </li>
                );
              })}
            </ol>
            <p className="flex justify-between font-mono text-xs text-muted">
              <span>
                QUESTÃO {position + 1} DE {session.total}
              </span>
              <span>{Math.round((position / session.total) * 100)}%</span>
            </p>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-[1fr_300px]">
            <Card className="p-6 sm:p-8">
              <AnswerQuestion key={question.id} question={question} nextHref={`/questoes/resolver?q=${next?.id ?? question.id}`} />
            </Card>
            <Card className="flex flex-col gap-4 p-6">
              <h2 className="font-semibold">Desempenho nesta sessão</h2>
              <p className="flex items-baseline gap-2">
                <span className="font-display text-4xl font-bold">{session.stats.correct}</span>
                <span className="text-sm text-muted">de {session.stats.answered} corretas</span>
              </p>
              <dl className="flex flex-col gap-3 border-t border-border pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted">{session.stats.subject}</dt>
                  <dd className="font-semibold">{session.stats.subjectRate}%</dd>
                </div>
                <ProgressBar value={session.stats.subjectRate} label="Acerto no assunto" />
                <div className="flex justify-between border-t border-border pt-3">
                  <dt className="text-muted">Tempo médio por questão</dt>
                  <dd className="font-semibold">{session.stats.avgTime}</dd>
                </div>
                <div className="flex justify-between border-t border-border pt-3">
                  <dt className="text-muted">Meta do dia</dt>
                  <dd className="font-semibold">{session.stats.goal}</dd>
                </div>
              </dl>
            </Card>
          </div>
        </Container>
      </main>
    </>
  );
}
