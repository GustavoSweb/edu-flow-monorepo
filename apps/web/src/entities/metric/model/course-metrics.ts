import type { MetricTotals } from "@eduflow/contracts";
import { formatMoney } from "@/shared/lib";

export const metricNumber = (value: number) => value.toLocaleString("pt-BR");
export const metricRate = (value: number | null) => value === null ? "—" : `${metricNumber(value)}%`;

export function metricCards(totals: MetricTotals) {
  return [
    { label: "Vendas confirmadas", value: metricNumber(totals.sales) },
    { label: "Receita após estornos", value: formatMoney(totals.revenueCents) },
    { label: "Progresso médio", value: metricRate(totals.averageProgress) },
    { label: "Taxa de conclusão", value: metricRate(totals.completionRate) },
  ];
}
