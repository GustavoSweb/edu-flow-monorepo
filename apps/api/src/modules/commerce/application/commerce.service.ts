import { Inject, Injectable, Logger } from "@nestjs/common";
import type { CheckoutQuote, CouponDto, CreateCoupon, CreateOrder, OrderCheckoutDto, OrderDto, QuoteDto } from "@eduflow/contracts";
import {
  CommerceError, CommerceRepository, PaymentGateway, PaymentSetupRejected, couponActive, paymentUnavailable,
  type CouponRecord, type OrderRecord, type PaymentEvent,
} from "../domain/commerce";

function couponView(coupon: CouponRecord): CouponDto {
  return { ...coupon, expiresAt: coupon.expiresAt?.toISOString() ?? null, active: couponActive(coupon, new Date()) };
}

function orderView(order: OrderRecord): OrderDto {
  return {
    id: order.id, courseTitle: order.courseTitle, courseSlug: order.course.slug, method: order.method, status: order.status,
    originalCents: order.originalCents, discountCents: order.discountCents, totalCents: order.totalCents,
    createdAt: order.createdAt.toISOString(), expiresAt: order.expiresAt?.toISOString() ?? null,
    accessUntil: order.enrollment?.revokedAt ? null : order.enrollment?.accessUntil.toISOString() ?? null,
    refundStatus: order.refund?.status ?? null,
  };
}

@Injectable()
export class CommerceService {
  private readonly logger = new Logger(CommerceService.name);

  constructor(
    @Inject(CommerceRepository) private readonly orders: CommerceRepository,
    @Inject(PaymentGateway) private readonly gateway: PaymentGateway,
  ) {}

  async coupons(courseId: string, ownerId: string) {
    return (await this.orders.coupons(courseId, ownerId)).map(couponView);
  }

  async createCoupon(courseId: string, ownerId: string, input: CreateCoupon) {
    return couponView(await this.orders.createCoupon(courseId, ownerId, input));
  }

  async quote(input: CheckoutQuote): Promise<QuoteDto> {
    const { originalCents, discountCents, totalCents, coupon } = await this.orders.quote(input);
    return { originalCents, discountCents, totalCents, coupon, paymentsEnabled: this.gateway.configured };
  }

  async start(buyerId: string, key: string, input: CreateOrder) {
    const order = await this.orders.start(buyerId, key, input, this.gateway.configured);
    return this.checkout(order);
  }

  async list(buyerId: string) { return (await this.orders.orders(buyerId)).map(orderView); }

  async detail(buyerId: string, id: string) { return orderView(await this.orders.order(id, buyerId)); }

  async resume(buyerId: string, id: string) { return this.checkout(await this.orders.order(id, buyerId)); }

  async cancel(buyerId: string, id: string) {
    return orderView(await this.cancelPending(await this.orders.order(id, buyerId)));
  }

  process(event: PaymentEvent) { return this.orders.process(event, new Date()); }

  async expire() {
    const expired = await this.orders.expired(new Date());
    for (const order of expired) {
      try {
        await this.cancelPending(order);
      } catch {
        this.logger.warn(`Não foi possível expirar o pedido ${order.id}; ele permanece pendente.`);
      }
    }
  }

  private async checkout(order: OrderRecord): Promise<OrderCheckoutDto> {
    if (order.status !== "PENDING") return { order: orderView(order), clientSecret: null };
    if (order.expiresAt && order.expiresAt <= new Date()) {
      const current = await this.cancelPending(order);
      return { order: orderView(current), clientSecret: null };
    }
    const intent = await this.prepare(order);
    const bound = await this.orders.bindIntent(order.id, intent.id);
    if (bound.status !== "PENDING") return { order: orderView(bound), clientSecret: null };
    if (intent.status === "canceled") {
      return { order: orderView(await this.orders.cancel(order.id, intent.id)), clientSecret: null };
    }
    if (intent.status === "succeeded" || intent.status === "processing") return { order: orderView(bound), clientSecret: null };
    if (!intent.clientSecret) throw paymentUnavailable();
    return { order: orderView(bound), clientSecret: intent.clientSecret };
  }

  private async cancelPending(order: OrderRecord) {
    if (order.status !== "PENDING") return order;
    if (!order.stripeIntentId && Date.now() - order.createdAt.getTime() > 23 * 3_600_000) {
      throw new CommerceError("CHECKOUT_CONFLICT", "Pedido antigo sem referência Stripe. Verifique-o antes de tentar novamente.");
    }
    let intentId = order.stripeIntentId;
    if (!intentId) {
      try {
        intentId = (await this.gateway.prepare(order)).id;
      } catch (error) {
        if (error instanceof PaymentSetupRejected) return this.orders.cancel(order.id, null);
        throw error;
      }
    }
    const bound = await this.orders.bindIntent(order.id, intentId);
    if (bound.status !== "PENDING") return bound;
    if (!await this.gateway.cancel(intentId)) return bound;
    return this.orders.cancel(order.id, intentId);
  }

  private async prepare(order: OrderRecord) {
    try {
      return await this.gateway.prepare(order);
    } catch (error) {
      if (error instanceof PaymentSetupRejected) await this.orders.cancel(order.id, null);
      throw error;
    }
  }
}
