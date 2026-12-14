import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCoursePlayer, getEnrolledCourse, LessonRow } from "@/entities/enrollment";
import { env } from "@/shared/config";
import { ButtonLink, Card, Container, FlowLine, IconCertificate, IconPdf, IconPlay, IconTile, PageHeader, ProgressBar } from "@/shared/ui";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const course = env.useMocks ? await getCoursePlayer(slug) : await getEnrolledCourse(slug);
  return { title: course ? `${course.title} · Meus cursos` : "Curso não encontrado · EduFlow" };
}

/** T12: página do curso matriculado, com módulos e aulas. */
export async function CoursePlayerPage({ params }: Props) {
  if (!env.useMocks) {
    const { slug } = await params;
    const course = await getEnrolledCourse(slug);
    if (!course) notFound();
    return (
      <Container className="flex flex-col gap-5 py-10">
        <PageHeader title={course.title} subtitle={`Acesso até ${new Date(course.accessUntil).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`} />
        <Card className="flex flex-col gap-3 p-5">
          <ProgressBar value={course.progress.percent} label="Progresso do curso" />
          <p className="text-sm text-muted">{course.progress.completed} de {course.progress.total} aulas concluídas · {course.progress.percent}%</p>
          {course.progress.certificate && <ButtonLink href="/certificados" size="sm" className="self-start">{course.progress.certificate === "ISSUED" ? "Ver certificado" : "Acompanhar emissão"}</ButtonLink>}
        </Card>
        {course.modules.map((module) => (
          <Card className="flex flex-col gap-3 p-5" key={module.id}>
            <h2 className="text-lg font-semibold">{module.title}</h2>
            <ul className="flex flex-col gap-2">
              {module.lessons.map((lesson) => (
                <li key={lesson.id}>
                  <ButtonLink size="sm" variant="secondary" href={`/meus-cursos/${slug}/aula/${lesson.id}`}>{lesson.title}{lesson.completed ? " · Concluída" : ""}</ButtonLink>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </Container>
    );
  }
  const course = await getCoursePlayer((await params).slug);
  if (!course) notFound();

  const current = course.modules.flatMap((m) => m.lessons).find((l) => l.status === "current");
  const totalDots = 12;
  const done = Math.round((course.progress / 100) * totalDots);

  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader
        eyebrow={[course.examBoard, course.area].filter(Boolean).join(" · ")}
        title={course.title}
        subtitle={`${course.modules.length} módulos · ${course.lessonsCount} aulas · ${course.questionsCount} questões · ${course.mockExamsCount} simulados`}
        actions={
          current && (
            <ButtonLink href={`/meus-cursos/${course.slug}/aula/${current.id}`}>
              <IconPlay size={18} /> Continuar aula
            </ButtonLink>
          )
        }
      />
      <Card className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Seu progresso</h2>
          <p className="font-mono text-sm text-muted">
            {course.progress}% · {course.doneLessons} de {course.lessonsCount} aulas
          </p>
        </div>
        <FlowLine total={totalDots} done={done} />
      </Card>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-3">
          {course.modules.map((m, i) => (
            <details key={m.title} open={i === course.currentModule} className="group rounded-lg border border-border bg-surface shadow-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
                <span className="font-semibold">
                  Módulo {i + 1} · {m.title}
                </span>
                <span className="flex items-center gap-3 font-mono text-sm text-muted">
                  {m.done}/{m.total}
                  <span aria-hidden="true" className="text-xs transition-transform group-open:rotate-180">
                    ▾
                  </span>
                </span>
              </summary>
              <div className="border-t border-border px-3 py-2">
                {m.lessons.length ? (
                  m.lessons.map((l) => <LessonRow key={l.id} lesson={l} href={`/meus-cursos/${course.slug}/aula/${l.id}`} />)
                ) : (
                  <p className="px-2 py-3 text-sm text-muted">{m.done === m.total ? "Módulo concluído." : "As aulas deste módulo aparecem aqui."}</p>
                )}
              </div>
            </details>
          ))}
        </div>
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-3 p-6">
            <IconTile>
              <IconCertificate />
            </IconTile>
            <h2 className="font-semibold">Certificado</h2>
            <p className="text-sm text-muted">Fica disponível automaticamente quando você concluir 100% do curso.</p>
            <ProgressBar value={course.progress} label="Progresso para o certificado" />
          </Card>
          <Card className="flex flex-col gap-3 p-6">
            <h2 className="font-semibold">Material do curso</h2>
            <ul className="flex flex-col gap-2">
              {course.materials.map((m) => (
                <li key={m}>
                  <Link href="#" className="flex items-center gap-2 text-[15px] text-link no-underline hover:underline">
                    <IconPdf size={18} /> {m}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </Container>
  );
}
