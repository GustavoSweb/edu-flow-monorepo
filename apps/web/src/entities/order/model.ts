import type { Tone } from "@/shared/ui";

export type OrderStatus = "PAID" | "PENDING" | "DECLINED" | "REFUNDED" | "FREE";
export type PaymentMethod = "Pix" | "Cartão";

export type Order = {
  id: string;
  student: string;
  email: string;
  course: string;
  courseShort: string;
  date: string;
  time: string;
  method: PaymentMethod;
  priceCents: number;
  discountCents: number;
  coupon?: string;
  amountCents: number;
  status: OrderStatus;
  providerId: string;
  /** Prazo do reembolso automático (7 dias). */
  refundUntil: string;
  refundable: boolean;
};

export type RefundStatus = "REFUNDED" | "REVIEW" | "DISPUTED";
export type Refund = { orderId: string; student: string; course: string; type: string; amountCents: number; status: RefundStatus; automatic: boolean };

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: Tone }> = {
  PAID: { label: "Pago", tone: "success" },
  PENDING: { label: "Pendente", tone: "warning" },
  DECLINED: { label: "Recusado", tone: "error" },
  REFUNDED: { label: "Reembolsado", tone: "neutral" },
  FREE: { label: "Cupom 100%", tone: "action" },
};

export const REFUND_STATUS: Record<RefundStatus, { label: string; tone: Tone }> = {
  REFUNDED: { label: "Estornado", tone: "success" },
  REVIEW: { label: "Em análise", tone: "warning" },
  DISPUTED: { label: "Contestado", tone: "error" },
};

const base = { email: "maria@email.com", student: "Maria Clara Souza", discountCents: 0, providerId: "", refundable: false, time: "14:02" };

export const MOCK_MY_ORDERS: Order[] = [
  {
    ...base,
    id: "EF-10428",
    course: "Escrevente Técnico Judiciário — TJ-SP",
    courseShort: "Escrevente — TJ-SP",
    date: "06/11/2026",
    method: "Pix",
    priceCents: 19700,
    discountCents: 3000,
    coupon: "EDITAL30",
    amountCents: 16700,
    status: "PAID",
    providerId: "pix_8f3k2l9q",
    refundUntil: "13/11/2026",
    refundable: true,
  },
  { ...base, id: "EF-09811", course: "Português para Tribunais", courseShort: "Português — Tribunais", date: "12/09/2026", method: "Cartão", priceCents: 9700, amountCents: 9700, status: "PAID", refundUntil: "19/09/2026" },
  { ...base, id: "EF-09102", course: "Raciocínio Lógico do zero", courseShort: "Raciocínio Lógico", date: "20/08/2026", method: "Pix", priceCents: 12700, discountCents: 12700, coupon: "BOASVINDAS", amountCents: 0, status: "FREE", refundUntil: "27/08/2026" },
];

export const MOCK_ALL_ORDERS: Order[] = [
  MOCK_MY_ORDERS[0]!,
  { ...base, id: "EF-10427", student: "João Pereira", email: "joao.p@email.com", course: "Agente de Polícia Federal", courseShort: "Agente — PF", date: "06/11/2026", method: "Cartão", priceCents: 29700, discountCents: 5000, coupon: "PF50", amountCents: 24700, status: "PAID", providerId: "pi_3Qx81", refundUntil: "13/11/2026" },
  { ...base, id: "EF-10426", student: "Rafael Torres", email: "rafael.t@email.com", course: "Escrevente Técnico Judiciário — TJ-SP", courseShort: "Escrevente — TJ-SP", date: "05/11/2026", method: "Pix", priceCents: 19700, amountCents: 19700, status: "PENDING", providerId: "pix_77ab01", refundUntil: "—" },
  { ...base, id: "EF-10425", student: "Larissa Melo", email: "larissa.m@email.com", course: "Escriturário — Banco do Brasil", courseShort: "Escriturário — BB", date: "05/11/2026", method: "Cartão", priceCents: 17700, amountCents: 17700, status: "DECLINED", providerId: "pi_3Qw55", refundUntil: "—" },
];

export const MOCK_REFUNDS: Refund[] = [
  { orderId: "EF-10428", student: "Maria Clara Souza", course: "Escrevente — TJ-SP", type: "No prazo (3 dias)", amountCents: 16700, status: "REFUNDED", automatic: true },
  { orderId: "EF-10301", student: "João Pereira", course: "Agente — PF", type: "Fora do prazo", amountCents: 24700, status: "REVIEW", automatic: false },
  { orderId: "EF-10190", student: "Larissa Melo", course: "Escriturário — BB", type: "Contestação no cartão", amountCents: 17700, status: "DISPUTED", automatic: false },
];
