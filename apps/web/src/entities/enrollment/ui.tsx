import Link from "next/link";
import { cn } from "@/shared/lib";
import { Badge, ButtonLink, IconPdf, IconPlay, IconQuestion, ProgressBar } from "@/shared/ui";
import type { Lesson, LessonKind, MyCourse } from "./model";

const KIND_ICON: Record<LessonKind, typeof IconPlay> = { video: IconPlay, pdf: IconPdf, questions: IconQuestion, code: IconPlay };

/** Ponto de status da aula: feito, atual (vazado) ou a fazer. */
export function LessonDot({ status }: { status: Lesson["status"] }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-3.5 shrink-0 rounded-full border-2",
        status === "done" && "border-line-done bg-line-done",
        status === "current" && "border-[3px] border-line-done bg-surface",
        status === "todo" && "border-line bg-surface",
      )}
    />
  );
}

const statusLabel = { done: "concluída", current: "aula atual", todo: "a fazer" } as const;

export function LessonRow({ lesson, href, compact }: { lesson: Lesson; href: string; compact?: boolean }) {
  const Icon = KIND_ICON[lesson.kind];
  return (
    <Link
      href={href}
      aria-current={lesson.status === "current" ? "step" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-sm px-2 py-2.5 text-[15px] text-fg no-underline hover:bg-sunken",
        lesson.status === "current" && "bg-action-soft font-semibold",
        compact && "py-2 text-sm",
      )}
    >
      <LessonDot status={lesson.status} />
      {!compact && <Icon size={18} className="shrink-0 text-action" />}
      <span className="flex-1">
        {lesson.title}
        {lesson.kind === "code" && (
          <Badge tone="neutral" className="ml-2 bg-accent px-1.5 py-0.5 text-[10px] text-on-accent">
            Código
          </Badge>
        )}
        <span className="sr-only"> ({statusLabel[lesson.status]})</span>
      </span>
      <span className="font-mono text-xs text-muted">{lesson.length}</span>
    </Link>
  );
}

/** Cartão de curso matriculado (T10). */
export function MyCourseCard({ course }: { course: MyCourse }) {
  const done = course.progress === 100;
  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-1">
      <div className={cn("flex min-h-[132px] flex-col justify-between gap-6 p-4", course.cover)}>
        <Badge tone="dark" className="self-start">
          {course.examBoard || "Curso"}
        </Badge>
        <h3 className="font-display text-lg leading-tight font-bold text-white">{course.title}</h3>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <p className="text-sm text-muted">
          {course.modulesCount} módulos · {course.questionsCount} questões
        </p>
        <div className="flex items-center gap-3">
          <ProgressBar value={course.progress} label={`Progresso em ${course.title}`} />
          <span className="font-mono text-xs font-semibold tabular-nums">{course.progress}%</span>
        </div>
        {done ? (
          <ButtonLink href="/certificados" variant="secondary" block className="mt-auto">
            Ver certificado
          </ButtonLink>
        ) : (
          <ButtonLink href={`/meus-cursos/${course.slug}`} block className="mt-auto">
            Continuar
          </ButtonLink>
        )}
      </div>
    </article>
  );
}
