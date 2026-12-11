import type { PayoutDto, RefundStatus } from "@eduflow/contracts";

export const refundLabels: Record<RefundStatus, string> = {
  REQUESTED: "Em análise", APPROVED: "Aprovado para estorno", PROCESSING: "Estorno em processamento",
  REJECTED: "Reembolso recusado", COMPLETED: "Reembolso confirmado", FAILED: "Falha no estorno",
};

export const payoutLabels: Record<PayoutDto["status"], string> = {
  SCHEDULED: "Agendado", PROCESSING: "Em processamento", TRANSFERRED: "Transferido", CANCELED: "Cancelado",
  REVERSAL_PENDING: "Reversão pendente", REVERSED: "Revertido",
};
