import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { API_CONFIG, type ApiConfig } from "../../../config";
import { PrismaService } from "../../../prisma";
import { stripeClient } from "../../../stripe-client";
import { CertificateQueue } from "../../certificates";
import { grantEnrollment } from "../../learning";
import { orderConfirmed } from "../../notifications";
import { schedulePayout } from "../../settlements";
import { CommerceError, paymentUnavailable, type SubscriptionEvent } from "../domain/commerce";

const conflict = (message: string) => new CommerceError("CHECKOUT_CONFLICT", message);
const missing = () => new CommerceError("ORDER_NOT_FOUND", "Assinatura não encontrada.");
const providerId = (value: string | { id: string } | null | undefined) => typeof value === "string" ? value : value?.id;
const courseFields = { course: { select: { slug: true, title: true, ownerId: true } } } as const;

@Injectable()
export class SubscriptionsService {
  private readonly stripe;
  constructor(@Inject(PrismaService) private readonly db: PrismaService, @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(CertificateQueue) private readonly certificates: CertificateQueue) {
    this.stripe = stripeClient(config);
  }

  async list(buyerId: string) {
    const subscriptions = await this.db.courseSubscription.findMany({
      where: { buyerId }, orderBy: { createdAt: "desc" }, include: courseFields,
    });
    return subscriptions.map(({ id, status, monthlyCents, paidThrough, course }) =>
      ({ id, status, monthlyCents, paidThrough, courseTitle: course.title, courseSlug: course.slug }));
  }

  async start(buyerId: string, slug: string) {
    const stripe = this.stripe;
    if (!stripe) throw paymentUnavailable();
    const subscription = await this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM users WHERE id = ${buyerId}::uuid FOR NO KEY UPDATE`;
      const buyer = await db.user.findFirst({ where: { id: buyerId, blockedAt: null, erasedAt: null }, select: { id: true } });
      if (!buyer) throw conflict("A conta não pode iniciar uma assinatura.");
      await db.$queryRaw`SELECT id FROM courses WHERE slug = ${slug} FOR SHARE`;
      const course = await db.course.findFirst({ where: { slug, status: "PUBLISHED" } });
      if (!course || !course.monthlyPriceCents) throw new CommerceError("COURSE_UNAVAILABLE", "Assinatura indisponível para este curso.");
      if (course.ownerId === buyerId) throw conflict("Você já tem acesso ao curso como instrutor.");
      const openKey = `${buyerId}/${course.id}`;
      const existing = await db.courseSubscription.findUnique({ where: { openKey }, include: courseFields });
      if (existing) {
        if (existing.status !== "PENDING") throw conflict("Você já tem uma assinatura para este curso.");
        return existing;
      }
      if (await db.order.findUnique({ where: { openKey }, select: { id: true } }) ||
        await db.enrollment.findFirst({
          where: { userId: buyerId, courseId: course.id, revokedAt: null, accessUntil: { gt: new Date() } }, select: { id: true },
        })) throw conflict("Já existe um pedido em aberto ou um acesso vigente para este curso.");
      return db.courseSubscription.create({
        data: { buyerId, courseId: course.id, openKey, monthlyCents: course.monthlyPriceCents }, include: courseFields,
      });
    });
    try {
      const base = new URL("/pedidos", this.config.WEB_ORIGIN).href;
      const session = subscription.stripeSessionId ? await stripe.checkout.sessions.retrieve(subscription.stripeSessionId)
        : await stripe.checkout.sessions.create({
          mode: "subscription", allowed_payment_method_types: ["card"], client_reference_id: subscription.id,
          success_url: `${base}?assinatura=processando`, cancel_url: base,
          subscription_data: { metadata: { eduflowSubscriptionId: subscription.id } },
          line_items: [{ quantity: 1, price_data: { currency: "brl", unit_amount: subscription.monthlyCents,
            recurring: { interval: "month" }, product_data: { name: subscription.course.title } } }],
        }, { idempotencyKey: `eduflow-subscription-${subscription.id}` });
      await this.db.courseSubscription.updateMany({ where: { id: subscription.id, status: "PENDING" }, data: { stripeSessionId: session.id } });
      if (session.status === "expired") {
        await this.endPending(subscription.id);
        throw conflict("A sessão expirou. Inicie a assinatura novamente.");
      }
      if (session.status !== "open" || !session.url) throw conflict("O pagamento já foi enviado. Acompanhe a assinatura em Meus pedidos.");
      return { url: session.url };
    } catch (error) {
      if (error instanceof CommerceError) throw error;
      throw paymentUnavailable();
    }
  }

  async cancel(buyerId: string, id: string) {
    const stripe = this.stripe;
    if (!stripe) throw paymentUnavailable();
    const row = await this.db.courseSubscription.findFirst({ where: { id, buyerId } });
    if (!row) throw missing();
    if (row.status === "ENDING" || row.status === "ENDED") return { status: row.status };
    try {
      if (row.status === "PENDING") {
        if (!row.stripeSessionId) throw conflict("Retome a assinatura antes de cancelar a sessão de pagamento.");
        const session = await stripe.checkout.sessions.retrieve(row.stripeSessionId);
        if (session.status === "complete") throw conflict("A confirmação do pagamento está em processamento.");
        if (session.status === "open") await stripe.checkout.sessions.expire(session.id);
        await this.endPending(id);
        return { status: "ENDED" };
      }
      if (!row.stripeId) throw paymentUnavailable();
      const result = await stripe.subscriptions.update(row.stripeId, { cancel_at_period_end: true });
      if (!result.cancel_at_period_end) throw paymentUnavailable();
      const updated = await this.db.courseSubscription.updateMany({
        where: { id, status: "ACTIVE" }, data: { status: "ENDING" },
      });
      return { status: updated.count ? "ENDING" : (await this.db.courseSubscription.findUniqueOrThrow({ where: { id } })).status };
    } catch (error) {
      if (error instanceof CommerceError) throw error;
      throw paymentUnavailable();
    }
  }

  async process(event: SubscriptionEvent) {
    if (event.kind === "subscription-session-expired") {
      await this.endPending(event.subscriptionId);
      return;
    }
    if (event.kind === "subscription-ended") {
      await this.db.courseSubscription.updateMany({
        where: { id: event.subscriptionId, OR: [{ stripeId: null }, { stripeId: event.stripeId }] },
        data: { status: "ENDED", openKey: null, stripeId: event.stripeId },
      });
      return;
    }
    const stripe = this.stripe;
    if (!stripe) throw paymentUnavailable();
    const invoice = await stripe.invoices.retrieve(event.invoiceId);
    const parent = invoice.parent?.subscription_details;
    const stripeId = providerId(parent?.subscription);
    const line = invoice.lines.data[0];
    const item = line?.parent?.subscription_item_details;
    const paidAt = invoice.status_transitions.paid_at;
    if (invoice.status !== "paid" || !stripeId || parent?.metadata?.eduflowSubscriptionId !== event.subscriptionId ||
      invoice.currency !== "brl" || !paidAt || invoice.lines.has_more || invoice.lines.data.length !== 1 ||
      !line || !item || item.proration || providerId(item.subscription) !== stripeId || line.period.end <= line.period.start ||
      !["subscription_create", "subscription_cycle"].includes(invoice.billing_reason ?? "")) return;
    const payments = await stripe.invoicePayments.list({ invoice: invoice.id, status: "paid", limit: 2 });
    const payment = payments.data[0];
    const intentId = providerId(payment?.payment.payment_intent);
    if (payments.has_more || payments.data.length !== 1 || !intentId || payment?.amount_paid !== invoice.amount_paid) return;
    const confirmedAt = new Date(paidAt * 1000);
    const paidThrough = new Date(line.period.end * 1000);
    const enrollmentId = await this.db.$transaction(async (db) => {
      const initial = await db.courseSubscription.findUnique({ where: { id: event.subscriptionId } });
      if (!initial) return;
      await db.$queryRaw`SELECT id FROM users WHERE id = ${initial.buyerId}::uuid FOR NO KEY UPDATE`;
      await db.$queryRaw`SELECT id FROM course_subscriptions WHERE id = ${initial.id}::uuid FOR UPDATE`;
      const row = await db.courseSubscription.findUniqueOrThrow({ where: { id: initial.id }, include: { ...courseFields, buyer: { select: { erasedAt: true } } } });
      if (row.buyer.erasedAt || (row.stripeId && row.stripeId !== stripeId) || invoice.amount_paid !== row.monthlyCents ||
        line.amount !== row.monthlyCents || await db.order.findUnique({ where: { stripeInvoiceId: invoice.id }, select: { id: true } })) return;
      const order = await db.order.create({ data: {
        buyerId: row.buyerId, courseId: row.courseId, instructorId: row.course.ownerId, courseTitle: row.course.title,
        subscriptionId: row.id, stripeInvoiceId: invoice.id, stripeIntentId: intentId,
        originalCents: row.monthlyCents, totalCents: row.monthlyCents, discountCents: 0, method: "CARD", status: "PAID",
        idempotencyKey: randomUUID(), requestFingerprint: invoice.id, confirmedAt,
      } });
      const { enrollment, restoredCompletion } = await grantEnrollment(db, order, confirmedAt, paidThrough);
      await schedulePayout(db, order, confirmedAt);
      await orderConfirmed(db, { ...order, course: row.course });
      await db.courseSubscription.update({ where: { id: row.id }, data: {
        stripeId, status: row.status === "PENDING" ? "ACTIVE" : row.status,
        paidThrough: !row.paidThrough || paidThrough > row.paidThrough ? paidThrough : row.paidThrough,
      } });
      return restoredCompletion ? enrollment.id : undefined;
    });
    if (enrollmentId) await this.certificates.dispatch(enrollmentId);
  }

  private endPending(id: string) {
    return this.db.courseSubscription.updateMany({
      where: { id, status: "PENDING", stripeId: null }, data: { status: "ENDED", openKey: null },
    });
  }
}
