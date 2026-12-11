import type { CheckoutQuote, CreateCoupon, CreateOrder, OrderDto } from "@eduflow/contracts";

export type CommerceCode = "ORDER_NOT_FOUND" | "COURSE_UNAVAILABLE" | "COUPON_INVALID" | "CHECKOUT_CONFLICT" | "PAYMENT_UNAVAILABLE" | "PAYMENT_REJECTED" | "INVALID_WEBHOOK" | "AMOUNT_TOO_SMALL";
export class CommerceError extends Error {
  constructor(readonly code: CommerceCode, message: string) { super(message); }
}

export const paymentUnavailable = () => new CommerceError("PAYMENT_UNAVAILABLE", "Pagamento temporariamente indisponível.");
export class PaymentSetupRejected extends CommerceError {
  constructor() { super("PAYMENT_REJECTED", "A Stripe não aceitou esta forma de pagamento para o pedido. Escolha outra forma ou tente novamente mais tarde."); }
}

export type CouponRecord = {
  id: string; code: string; percent: number; used: number; maxUses: number | null; expiresAt: Date | null;
};
export type Quote = {
  originalCents: number; discountCents: number; totalCents: number; coupon: string | null; couponId: string | null;
};
export type OrderRecord = Omit<OrderDto, "courseSlug" | "createdAt" | "expiresAt" | "accessUntil" | "refundStatus"> & {
  buyerId: string; courseId: string; createdAt: Date; expiresAt: Date | null;
  stripeIntentId: string | null; course: { slug: string }; enrollment: { accessUntil: Date; revokedAt: Date | null } | null;
  refund: { status: OrderDto["refundStatus"] } | null;
};
export type PaymentEvent = {
  id: string; intentId: string; orderId: string; outcome: "PAID" | "CANCELED" | "FAILED";
  currency: string; amount: number; occurredAt?: number;
};
export type Intent = { id: string; clientSecret: string | null; status: string };
export type RefundEvent = { id: string; orderId: string };
export type SubscriptionEvent = { id: string; subscriptionId: string } & (
  { kind: "subscription-paid"; invoiceId: string } |
  { kind: "subscription-ended"; stripeId: string } |
  { kind: "subscription-session-expired" }
);

export abstract class CommerceRepository {
  abstract coupons(courseId: string, ownerId: string): Promise<CouponRecord[]>;
  abstract createCoupon(courseId: string, ownerId: string, input: CreateCoupon): Promise<CouponRecord>;
  abstract quote(input: CheckoutQuote): Promise<Quote>;
  abstract start(buyerId: string, key: string, input: CreateOrder, paymentsEnabled: boolean): Promise<OrderRecord>;
  abstract orders(buyerId: string): Promise<OrderRecord[]>;
  abstract order(id: string, buyerId: string): Promise<OrderRecord>;
  abstract bindIntent(id: string, intentId: string): Promise<OrderRecord>;
  abstract process(event: PaymentEvent, confirmedAt: Date): Promise<void>;
  abstract cancel(id: string, intentId: string | null): Promise<OrderRecord>;
  abstract expired(now: Date): Promise<OrderRecord[]>;
}

export abstract class PaymentGateway {
  abstract readonly configured: boolean;
  abstract prepare(order: OrderRecord): Promise<Intent>;
  abstract cancel(intentId: string): Promise<boolean>;
  abstract verify(payload: Buffer, signature: string): PaymentEvent | RefundEvent | SubscriptionEvent | null;
}

export function couponActive(coupon: CouponRecord, now: Date) {
  return (!coupon.expiresAt || coupon.expiresAt > now) && (coupon.maxUses === null || coupon.used < coupon.maxUses);
}

export function calculateQuote(originalCents: number, coupon: CouponRecord | null): Quote {
  const discountCents = coupon ? Math.min(originalCents, Math.round(originalCents * coupon.percent / 100)) : 0;
  const totalCents = originalCents - discountCents;
  if (totalCents > 0 && totalCents < 50) throw new CommerceError("AMOUNT_TOO_SMALL", "O valor mínimo para pagamento online é R$ 0,50.");
  return { originalCents, discountCents, totalCents, coupon: coupon?.code ?? null, couponId: coupon?.id ?? null };
}
