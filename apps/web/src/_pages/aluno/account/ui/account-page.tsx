import { requireSession } from "@/entities/session";
import { LogoutButton } from "@/features/logout";
import { ButtonLink } from "@/shared/ui";
import { env } from "@/shared/config";

const roles = { STUDENT: "Aluno", INSTRUCTOR: "Instrutor", ADMIN: "Administrador" };

export async function AccountPage() {
  const user = await requireSession();
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-6 py-16">
      <h1 className="text-3xl font-bold">Minha conta</h1>
      <p>{user.name}</p>
      <p>{user.email}</p>
      <p>{roles[user.role]}</p>
      <ButtonLink className="self-start" href={user.role === "ADMIN" ? "/admin/solicitacoes" : user.role === "INSTRUCTOR" ? "/quero-ser-instrutor/status" : "/quero-ser-instrutor"}>
        {user.role === "ADMIN" ? "Solicitações de instrutor" : user.role === "INSTRUCTOR" ? "Ver minha aprovação" : "Quero ser instrutor"}
      </ButtonLink>
      {user.role === "INSTRUCTOR" && <ButtonLink className="self-start" href="/instrutor/cursos">Meus cursos</ButtonLink>}
      {user.role === "INSTRUCTOR" && <ButtonLink className="self-start" href="/instrutor/questoes/nova" variant="secondary">Cadastrar questão</ButtonLink>}
      {user.role === "ADMIN" && <ButtonLink className="self-start" href="/admin/questoes">Banco de questões</ButtonLink>}
      {user.role === "ADMIN" && <ButtonLink className="self-start" href="/admin/cursos?aba=revisao">Revisar cursos</ButtonLink>}
      {user.role !== "ADMIN" && <ButtonLink className="self-start" href="/meus-cursos" variant="secondary">Cursos matriculados</ButtonLink>}
      {!env.useMocks && <ButtonLink className="self-start" href="/minha-conta/privacidade" variant="secondary">Privacidade e dados pessoais</ButtonLink>}
      <LogoutButton className="text-link underline" />
    </main>
  );
}
