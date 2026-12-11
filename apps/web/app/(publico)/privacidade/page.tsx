import { ButtonLink, Card, Container, PageHeader } from "@/shared/ui";

export const metadata = { title: "Privacidade · EduFlow" };

export default function PublicPrivacyPage() {
  return <Container className="grid max-w-3xl gap-5 py-12">
    <PageHeader title="Privacidade no EduFlow" />
    <Card className="grid gap-3 p-6">
      <h2 className="font-semibold">Seus dados pessoais</h2>
      <p>Na área da conta, você pode baixar um arquivo com os dados do seu perfil e os registros associados às suas atividades.</p>
      <h2 className="font-semibold">Solicitação de exclusão</h2>
      <p>Você pode solicitar a exclusão da conta, acompanhar o protocolo e consultar a resposta da equipe. O atendimento considera as obrigações de conservação aplicáveis.</p>
      <div><ButtonLink href="/minha-conta/privacidade">Abrir privacidade da conta</ButtonLink></div>
    </Card>
  </Container>;
}
