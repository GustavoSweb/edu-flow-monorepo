import { getConnectInstructors, getPayouts } from "@/entities/settlement";
import { LinkConnectAccount } from "./manage-settlement";
import { env } from "@/shared/config";
import { ButtonLink, Card, Container, PageHeader } from "@/shared/ui";
import { PayoutList } from "@/widgets/payout-list";

export async function AdminPayoutsPage() {
  const [payouts, instructors] = env.useMocks ? [[], []] : await Promise.all([getPayouts(true), getConnectInstructors()]);
  return <Container className="grid gap-5 py-10">
    <PageHeader title="Repasses D+8" actions={<ButtonLink href="/admin/reembolsos" variant="secondary">Reembolsos</ButtonLink>} />
    <PayoutList payouts={payouts} />
    <h2 className="text-2xl font-semibold">Contas Stripe Connect</h2>
    <p>Use uma conta brasileira já cadastrada na plataforma Stripe e habilitada para transferências.</p>
    {instructors.map((instructor) => <Card key={instructor.id} className="grid gap-3 p-5">
      <h3 className="font-semibold">{instructor.name}</h3>
      <LinkConnectAccount id={instructor.id} accountId={instructor.accountId} />
    </Card>)}
  </Container>;
}
