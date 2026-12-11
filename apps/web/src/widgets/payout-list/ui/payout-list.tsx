import type { PayoutDto } from "@eduflow/contracts";
import { payoutLabels } from "@/entities/settlement";
import { formatMoney } from "@/shared/lib";
import { Card, KeyValues } from "@/shared/ui";

const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

export function PayoutList({ payouts }: { payouts: PayoutDto[] }) {
  return <div className="grid gap-3">
    {payouts.length === 0 && <p>Nenhum repasse registrado.</p>}
    {payouts.map((payout) => <Card key={payout.id} className="grid gap-3 p-5">
      <h2 className="font-semibold">{payout.course} · {payoutLabels[payout.status]}</h2>
      <KeyValues rows={[
        ["Instrutor", payout.instructor], ["Valor da venda", formatMoney(payout.grossCents)],
        ["Comissão EduFlow", formatMoney(payout.platformFeeCents)],
        ["Taxa Stripe", payout.gatewayFeeCents === null ? "A apurar" : formatMoney(payout.gatewayFeeCents)],
        ["Líquido", payout.netCents === null ? "A apurar" : formatMoney(payout.netCents)],
        ["Data prevista", date.format(new Date(payout.scheduledFor))],
        ...(payout.transferredAt ? [["Transferido em", date.format(new Date(payout.transferredAt))] as [string, string]] : []),
      ]} />
      {payout.issue && <p className="text-sm text-muted">{payout.issue}</p>}
    </Card>)}
  </div>;
}
