import type { NotificationKind } from "@eduflow/contracts";

export const notificationStatusChanged = "eduflow:notifications-read";

export const notificationLabels: Record<NotificationKind, { category: string; action: string }> = {
  PURCHASE_CONFIRMED: { category: "Compra", action: "Abrir curso" },
  ENROLLMENT_GRANTED: { category: "Matrícula", action: "Abrir curso" },
  INSTRUCTOR_APPROVED: { category: "Perfil de instrutor", action: "Ver solicitação" },
  INSTRUCTOR_REJECTED: { category: "Perfil de instrutor", action: "Ver solicitação" },
  COURSE_APPROVED: { category: "Revisão de curso", action: "Abrir curso" },
  COURSE_CHANGES_REQUESTED: { category: "Revisão de curso", action: "Ver ajustes" },
  REFUND_REQUESTED: { category: "Reembolso", action: "Acompanhar pedido" },
  REFUND_CONFIRMED: { category: "Reembolso", action: "Acompanhar pedido" },
  REFUND_REJECTED: { category: "Reembolso", action: "Acompanhar pedido" },
  REFUND_FAILED: { category: "Reembolso", action: "Acompanhar pedido" },
  CERTIFICATE_ISSUED: { category: "Certificado", action: "Ver certificados" },
};
