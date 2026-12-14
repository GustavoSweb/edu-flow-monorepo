import { Suspense } from "react";
import { GoogleAuth } from "@/features/google-auth";
import type { PrivacyRequestDto } from "@eduflow/contracts";
import { authenticatedHttp } from "@/shared/server-api";
import { env } from "@/shared/config";
import { ButtonLink, Card, Container, PageHeader } from "@/shared/ui";
import { PrivacyForm } from "./privacy-form";

export async function PrivacyPage() {
  const initial = env.useMocks ? null : await authenticatedHttp<PrivacyRequestDto | null>("/me/deletion-request");
  return <Container className="grid max-w-3xl gap-5 py-12">
    <PageHeader title="Privacidade e dados pessoais" actions={<ButtonLink href="/cursos" variant="secondary">Voltar ao catálogo</ButtonLink>} />
    <Suspense><GoogleAuth intent="link" /></Suspense>
    <Card className="grid gap-3 p-6">
      <h2 className="font-semibold">Exportar meus dados</h2>
      <p>Baixe em JSON os dados da sua conta e os registros associados às suas atividades no EduFlow.</p>
      {!env.useMocks && <div><a href="/api/me/data-export" download className="font-semibold text-link underline">Baixar meus dados</a></div>}
    </Card>
    <Card className="grid gap-3 p-6">
      <h2 className="font-semibold">Solicitar exclusão da conta</h2>
      <p>O pedido segue para análise. A equipe pode conservar os registros necessários ao cumprimento de obrigações aplicáveis.</p>
      {!env.useMocks && <PrivacyForm initial={initial} />}
    </Card>
  </Container>;
}
