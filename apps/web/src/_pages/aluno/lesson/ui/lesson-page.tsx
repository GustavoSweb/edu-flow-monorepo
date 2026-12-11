import type { Metadata } from "next";
import type { CodeSubmissionDto } from "@eduflow/contracts";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCoursePlayer, getEnrolledCourse, getEnrolledLesson, getLesson, LessonRow } from "@/entities/enrollment";
import { env } from "@/shared/config";
import { authenticatedHttp } from "@/shared/server-api";
import { CodeRunner } from "@/features/code-runner";
import { CompleteLessonButton, LessonVideo } from "@/features/lesson-progress";
import { ButtonLink, Card, IconArrowLeft, IconLink, IconPdf, IconPlay, ProgressBar } from "@/shared/ui";

type Props = { params: Promise<{ slug: string; lessonId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, lessonId } = await params;
  const lesson = env.useMocks ? await getLesson(slug, lessonId) : await getEnrolledLesson(slug, lessonId);
  return { title: lesson ? `${lesson.title} · EduFlow` : "Aula não encontrada · EduFlow" };
}

function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>,
      )}
    </>
  );
}

function VideoPlayer({ length }: { length: string }) {
  return (
    <figure className="relative aspect-video overflow-hidden rounded-lg bg-code-bg text-white">
      <button type="button" aria-label="Reproduzir vídeo" className="absolute inset-0 m-auto grid size-[72px] place-items-center rounded-full bg-white/15 hover:bg-white/25">
        <IconPlay size={36} />
      </button>
      <figcaption className="absolute inset-x-5 bottom-4 flex flex-col gap-3">
        <span className="h-1 rounded-full bg-white/20">
          <span className="block h-full w-[38%] rounded-full bg-accent" />
        </span>
        <span className="flex justify-between font-mono text-sm">
          07:12 / {length.replace(" min", ":04")}
          <span className="font-sans text-xs text-white/70">1x · Legendas · Tela cheia</span>
        </span>
      </figcaption>
    </figure>
  );
}

/** T13: aula em vídeo ou prática de código, com a trilha do módulo ao lado. */
export async function LessonPage({ params }: Props) {
  if (!env.useMocks) {
    const { slug, lessonId } = await params;
    const [lesson, course] = await Promise.all([getEnrolledLesson(slug, lessonId), getEnrolledCourse(slug)]);
    if (!lesson || !course) notFound();
    const lessons = course.modules.flatMap((module) => module.lessons);
    const current = lessons.findIndex(({ id }) => id === lessonId);
    const next = current < 0 ? undefined : lessons[current + 1];
    const hasVideo = lesson.kind === "VIDEO" && lesson.assetUrl;
    const endpoint = `/me/enrollments/${encodeURIComponent(slug)}/lessons/${lessonId}/submissions`;
    const submissions = lesson.practice ? await authenticatedHttp<CodeSubmissionDto[]>(endpoint) : [];
    return (
      <main className="mx-auto flex max-w-4xl flex-col gap-5 px-6 py-10">
        <ButtonLink href={`/meus-cursos/${slug}`} variant="secondary" className="self-start">Voltar ao curso</ButtonLink>
        <h1 className="font-display text-3xl font-bold">{lesson.title}</h1>
        <p className="text-sm text-muted" aria-live="polite">{course.progress.percent}% do curso concluído</p>
        {lesson.description && <p className="whitespace-pre-wrap text-muted">{lesson.description}</p>}
        {lesson.kind === "TEXT" && <p className="whitespace-pre-wrap">{lesson.content}</p>}
        {lesson.kind === "LINK" && <a href={lesson.content} target="_blank" rel="noreferrer" className="text-link underline">Abrir material da aula</a>}
        {lesson.kind === "PDF" && lesson.assetUrl && <a href={lesson.assetUrl} target="_blank" rel="noreferrer" className="text-link underline">{lesson.assetName ?? "Abrir PDF"}</a>}
        {lesson.practice && <CodeRunner key={`practice-${lessonId}`} exercise={lesson.practice} endpoint={endpoint} history={submissions} />}
        {hasVideo
          ? <LessonVideo key={lessonId} title={lesson.title} url={hasVideo} allowDownload={lesson.allowDownload} slug={slug} lessonId={lessonId} initiallyDone={lesson.completed} />
          : <CompleteLessonButton key={lessonId} slug={slug} lessonId={lessonId} initiallyDone={lesson.completed} />}
        {next && <ButtonLink href={`/meus-cursos/${slug}/aula/${next.id}`} variant="secondary" className="self-start">Próxima aula</ButtonLink>}
      </main>
    );
  }
  const { slug, lessonId } = await params;
  const [lesson, player] = await Promise.all([getLesson(slug, lessonId), getCoursePlayer(slug)]);
  if (!lesson || !player) notFound();

  const moduleIndex = player.modules.findIndex((m) => m.lessons.some((l) => l.id === lessonId));
  const href = (id: string) => `/meus-cursos/${slug}/aula/${id}`;

  return (
    <div className="grid lg:grid-cols-[320px_1fr]">
      <aside className="border-border bg-surface px-6 py-8 lg:min-h-[calc(100dvh-4rem)] lg:border-r">
        <p className="font-mono text-xs font-semibold tracking-[0.14em] text-muted uppercase">Curso</p>
        <Link href={`/meus-cursos/${slug}`} className="mt-2 block font-display text-xl leading-tight font-bold text-fg no-underline hover:underline">
          {lesson.courseTitle}
        </Link>
        <div className="mt-4 flex items-center gap-3">
          <ProgressBar value={lesson.progress} label="Progresso no curso" />
          <span className="font-mono text-xs">{lesson.progress}%</span>
        </div>
        <nav aria-label="Aulas do módulo" className="mt-6 flex flex-col gap-5">
          {player.modules.map((m, i) =>
            m.lessons.length && (i === moduleIndex || i === moduleIndex - 1) ? (
              <div key={m.title}>
                <p className="mb-2 flex justify-between font-mono text-xs font-semibold tracking-[0.1em] text-muted uppercase">
                  <span>
                    Módulo {i + 1} · {m.title}
                  </span>
                  <span>
                    {m.done}/{m.total}
                  </span>
                </p>
                {m.lessons.map((l) => (
                  <LessonRow key={l.id} lesson={l.id === lessonId ? { ...l, status: "current" } : l.status === "current" ? { ...l, status: "todo" } : l} href={href(l.id)} compact />
                ))}
              </div>
            ) : null,
          )}
        </nav>
      </aside>

      <article className="flex max-w-[1080px] flex-col gap-6 px-4 py-8 sm:px-10">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">{lesson.moduleLabel}</p>
          <h1 className="font-display text-4xl font-bold">{lesson.title}</h1>
          <p className="flex flex-wrap gap-2">
            {(lesson.kind === "code" ? ["Python", "Aula prática", lesson.length] : ["Vídeo", lesson.length, "Resumo em PDF"]).map((t) => (
              <span key={t} className="rounded-full bg-sunken px-3 py-1 font-mono text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">
                {t}
              </span>
            ))}
          </p>
        </div>

        {lesson.practice ? (
          <>
            <div className="flex max-w-3xl flex-col gap-3 text-[17px] leading-relaxed">
              {lesson.practice.intro.map((p) => (
                <p key={p}>
                  <Rich text={p} />
                </p>
              ))}
            </div>
            <CodeRunner file={lesson.practice.file} exercise={{ starter: lesson.practice.starter,
              tests: [{ name: "Inverte a palavra edital", stdin: "", expectedOutput: "latide" }] }} />
          </>
        ) : (
          <>
            <VideoPlayer length={lesson.length} />
            <p className="leading-relaxed text-muted">{lesson.description}</p>
            {lesson.materials.length > 0 && (
              <Card className="flex flex-col gap-3 p-6">
                <h2 className="font-semibold">Material da aula</h2>
                <ul className="flex flex-col gap-2">
                  {lesson.materials.map((m) => (
                    <li key={m.label}>
                      <a href="#" className="flex items-center gap-2 text-[15px] text-link no-underline hover:underline">
                        {m.kind === "pdf" ? <IconPdf size={18} /> : <IconLink size={18} />} {m.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
          {lesson.prev ? (
            <ButtonLink href={href(lesson.prev.id)} variant="secondary">
              <IconArrowLeft size={18} /> {lesson.prev.title}
            </ButtonLink>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap gap-3">
            {lesson.kind !== "code" && <CompleteLessonButton lessonId={lesson.id} />}
            {lesson.next && <ButtonLink href={href(lesson.next.id)}>{lesson.kind === "code" ? "Concluir aula e seguir" : `Próxima: ${lesson.next.title}`}</ButtonLink>}
          </div>
        </div>
      </article>
    </div>
  );
}
