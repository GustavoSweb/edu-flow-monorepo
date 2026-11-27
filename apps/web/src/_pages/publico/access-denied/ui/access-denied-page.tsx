import type { Metadata } from "next";
import { getSession, homeFor } from "@/entities/session";
import { ButtonLink, Container, IconLock, ResultIcon } from "@/shared/ui";
import { AppHeader } from "@/widgets/app-header";
import { SiteHeader } from "@/widgets/site-header";

export const metadata: Metadata = { title: "Acesso negado · EduFlow" };

/** T05: o proxy reescreve para cá quando o perfil não pode abrir a rota (403). */
export async function AccessDeniedPage() {
  const user = await getSession();
  const isStudent = user?.role === "STUDENT";
  return (
    <>
      {user ? <AppHeader role={user.role} initials={user.initials} name={user.name} /> : <SiteHeader />}
      <main id="conteudo">
        <Container className="flex max-w-[640px] flex-col items-center gap-5 py-24 text-center">
          <ResultIcon tone="action">
            <IconLock size={34} />
          </ResultIcon>
          <h1 className="font-display text-4xl font-bold">{isStudent ? "Esta área é para instrutores." : "Você não tem acesso a esta área."}</h1>
          <p className="text-lg text-muted">
            {isStudent
              ? "Seu perfil é de aluno, por isso esta página não está disponível. Se você ensina para concursos, pode pedir acesso de instrutor."
              : "Seu perfil não tem permissão para abrir esta página. Se acha que é um engano, fale com a equipe do EduFlow."}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <ButtonLink href={user ? homeFor(user.role) : "/"} variant={isStudent ? "secondary" : "primary"}>
              {isStudent ? "Voltar para meus cursos" : "Voltar para o início"}
            </ButtonLink>
            {isStudent && <ButtonLink href="/quero-ser-instrutor">Quero ser instrutor</ButtonLink>}
          </div>
          <p className="font-mono text-xs text-muted">Código: 403 · acesso negado por perfil</p>
        </Container>
      </main>
    </>
  );
}
