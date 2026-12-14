import type { Metadata } from "next";
import { getEnrollments, getMyCourses, getStudentHome, MyCourseCard } from "@/entities/enrollment";
import { env } from "@/shared/config";
import { requireSession } from "@/entities/session";
import { ButtonLink, Card, Container, FlowLine, IconPlay, PageHeader, ProgressBar } from "@/shared/ui";

export const metadata: Metadata = { title: "Meus cursos · EduFlow" };

/** T10: área do aluno. */
export async function StudentHomePage() {
  if (!env.useMocks) {
    const courses = await getEnrollments();
    return (
      <Container className="flex flex-col gap-6 py-10">
        <PageHeader title="Meus cursos" />
        {courses.length === 0 && <p>Você ainda não tem cursos com acesso ativo.</p>}
        <div className="grid gap-4 md:grid-cols-2">
          {courses.map((course) => (
            <Card key={course.slug} className="flex flex-col gap-3 p-6">
              <h2 className="font-display text-xl font-bold">{course.title}</h2>
              <p className="text-sm text-muted">{course.examBoard && `${course.examBoard} · `}{course.modulesCount} módulos</p>
              <p className="text-sm text-muted">Acesso até {new Date(course.accessUntil).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
              <ProgressBar value={course.progress.percent} label={`Progresso em ${course.title}`} />
              <p className="text-sm text-muted">{course.progress.completed} de {course.progress.total} aulas concluídas · {course.progress.percent}%</p>
              <ButtonLink href={`/meus-cursos/${course.slug}`} className="self-start">Abrir curso</ButtonLink>
            </Card>
          ))}
        </div>
        <ButtonLink href="/cursos" variant="secondary" className="self-start">Ver catálogo</ButtonLink>
      </Container>
    );
  }
  const [user, home, courses] = await Promise.all([requireSession(), getStudentHome(), getMyCourses()]);
  const { resume, dailyGoal, nextMock } = home;
  return (
    <Container className="flex flex-col gap-10 py-10">
      <div>
        <h1 className="font-display text-4xl font-bold">Olá, {user.firstName}.</h1>
        <p className="mt-2 text-muted">
          Faltam {home.daysToExam} dias para a prova do {home.examName}. Bom ritmo esta semana.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <Card className="flex flex-col gap-5 p-7">
          <p className="flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.14em] uppercase">
            <span aria-hidden="true" className="size-3 rounded-full border-2 border-fg bg-accent" /> Continue de onde parou
          </p>
          <div>
            <h2 className="font-display text-2xl font-bold">{resume.title}</h2>
            <p className="mt-2 text-muted">{resume.context}</p>
          </div>
          <FlowLine total={6} done={2} label={`Módulo ${resume.module} de ${resume.modules}`} />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="font-mono text-sm text-muted">
              Módulo {resume.module} de {resume.modules} · {resume.progress}% do curso
            </p>
            <ButtonLink href={`/meus-cursos/${resume.slug}/aula/${resume.lessonId}`}>
              <IconPlay size={18} /> Continuar aula
            </ButtonLink>
          </div>
        </Card>
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-3 p-6">
            <p className="text-sm text-muted">Meta do dia</p>
            <p className="font-display text-2xl font-bold">
              {dailyGoal.done} / {dailyGoal.total} questões
            </p>
            <ProgressBar value={(dailyGoal.done / dailyGoal.total) * 100} label="Meta do dia" />
            <ButtonLink href="/questoes" variant="secondary" block>
              Responder questões
            </ButtonLink>
          </Card>
          <Card className="flex flex-col gap-1 p-6">
            <p className="text-sm text-muted">Próximo simulado</p>
            <p className="font-semibold">{nextMock.title}</p>
            <p className="text-sm text-muted">{nextMock.meta}</p>
          </Card>
        </div>
      </div>

      <section aria-labelledby="meus-cursos" className="flex flex-col gap-5">
        <h2 id="meus-cursos" className="font-display text-2xl font-bold">
          Meus cursos
        </h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <MyCourseCard key={c.slug} course={c} />
          ))}
        </div>
      </section>
    </Container>
  );
}
