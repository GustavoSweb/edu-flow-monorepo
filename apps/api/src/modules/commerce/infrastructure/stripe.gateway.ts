import { Inject, Injectable, Logger } from "@nestjs/common";
import Stripe from "stripe";
import { z } from "zod";
import { API_CONFIG, type ApiConfig } from "../../../config";
import { stripeClient } from "../../../stripe-client";
import { CommerceError, PaymentGateway, PaymentSetupRejected, paymentUnavailable, type OrderRecord, type PaymentEvent, type RefundEvent, type SubscriptionEvent } from "../domain/commerce";

@Injectable()
export class StripeGateway extends PaymentGateway {
  private readonly client: Stripe | undefined;
  private readonly logger = new Logger(StripeGateway.name);
  readonly configured: boolean;
  private readonly live: boolean;

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {
    super();
    const key = config.STRIPE_SECRET_KEY;
    this.configured = Boolean(key);
    this.live = /^(sk|rk)_live_/.test(key ?? "");
    this.client = stripeClient(config);
  }

  async prepare(order: OrderRecord) {
    if (!this.client || order.method === "FREE") throw paymentUnavailable();
    try {
      const intent = order.stripeIntentId
        ? await this.client.paymentIntents.retrieve(order.stripeIntentId)
        : await this.client.paymentIntents.create({
          amount: order.totalCents,
          currency: "brl",
          allowed_payment_method_types: [order.method === "PIX" ? "pix" : "card"],
          ...(order.method === "PIX" ? { payment_method_options: { pix: { expires_after_seconds: 1800 } } } : {}),
          metadata: { orderId: order.id },
        }, { idempotencyKey: `eduflow-order-${order.id}` });
      if (intent.metadata.orderId !== order.id || intent.amount !== order.totalCents || intent.currency !== "brl"
        || !intent.payment_method_types.includes(order.method === "PIX" ? "pix" : "card") || intent.livemode !== this.live) {
        this.logger.warn(`PaymentIntent incompatível com o pedido ${order.id}.`);
        throw paymentUnavailable();
      }
      return { id: intent.id, clientSecret: intent.client_secret, status: intent.status };
    } catch (error) {
      if (error instanceof Stripe.errors.StripeError) {
        this.logger.warn(`Stripe recusou a preparação do pedido ${order.id} (${error.type}).`);
        if (!order.stripeIntentId && error instanceof Stripe.errors.StripeInvalidRequestError && error.statusCode === 400
          && !error.payment_intent && error.code !== "idempotency_key_in_use" && error.code !== "lock_timeout") {
          throw new PaymentSetupRejected();
        }
      }
      throw paymentUnavailable();
    }
  }

  async cancel(intentId: string) {
    if (!this.client) throw paymentUnavailable();
    try {
      const current = await this.client.paymentIntents.retrieve(intentId);
      if (current.status === "canceled") return true;
      if (current.status === "succeeded" || current.status === "processing") return false;
      const canceled = await this.client.paymentIntents.cancel(intentId, { cancellation_reason: "abandoned" }, { idempotencyKey: `eduflow-cancel-${intentId}` });
      return canceled.status === "canceled";
    } catch (error) {
      if (error instanceof Stripe.errors.StripeError && error.code === "payment_intent_unexpected_state") return false;
      throw paymentUnavailable();
    }
  }

  verify(payload: Buffer, signature: string): PaymentEvent | RefundEvent | SubscriptionEvent | null {
    if (!this.client || !this.config.STRIPE_WEBHOOK_SECRET) throw paymentUnavailable();
    let event: Stripe.Event;
    try {
      event = this.client.webhooks.constructEvent(payload, signature, this.config.STRIPE_WEBHOOK_SECRET);
    } catch {
      throw new CommerceError("INVALID_WEBHOOK", "Assinatura Stripe inválida.");
    }
    if (event.livemode !== this.live) throw new CommerceError("INVALID_WEBHOOK", "Ambiente Stripe incompatível.");
    if (event.type === "invoice.paid") {
      const subscriptionId = z.uuid().safeParse(event.data.object.parent?.subscription_details?.metadata?.eduflowSubscriptionId);
      return subscriptionId.success ? { id: event.id, kind: "subscription-paid", subscriptionId: subscriptionId.data, invoiceId: event.data.object.id } : null;
    }
    if (event.type === "customer.subscription.deleted") {
      const subscriptionId = z.uuid().safeParse(event.data.object.metadata?.eduflowSubscriptionId);
      return subscriptionId.success ? { id: event.id, kind: "subscription-ended", subscriptionId: subscriptionId.data, stripeId: event.data.object.id } : null;
    }
    if (event.type === "checkout.session.expired" && event.data.object.mode === "subscription") {
      const subscriptionId = z.uuid().safeParse(event.data.object.client_reference_id);
      return subscriptionId.success ? { id: event.id, kind: "subscription-session-expired", subscriptionId: subscriptionId.data } : null;
    }
    if (event.type === "refund.created" || event.type === "refund.updated" || event.type === "refund.failed") {
      const orderId = z.uuid().safeParse(event.data.object.metadata?.orderId);
      return orderId.success ? { id: event.id, orderId: orderId.data } : null;
    }
    if (event.type !== "payment_intent.succeeded" && event.type !== "payment_intent.canceled" && event.type !== "payment_intent.payment_failed") return null;
    const intent = event.data.object;
    const orderId = z.uuid().safeParse(intent.metadata?.orderId);
    if (!orderId.success) return null;
    const paid = event.type === "payment_intent.succeeded";
    const failed = event.type === "payment_intent.payment_failed";
    if (intent.status !== (paid ? "succeeded" : failed ? "requires_payment_method" : "canceled")) return null;
    return {
      id: event.id, intentId: intent.id, orderId: orderId.data, outcome: paid ? "PAID" : failed ? "FAILED" : "CANCELED",
      occurredAt: event.created,
      currency: intent.currency, amount: paid ? intent.amount_received : intent.amount,
    };
  }
}
