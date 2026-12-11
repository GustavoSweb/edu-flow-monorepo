import { Inject, Injectable, Logger } from "@nestjs/common";
import type { CheckoutQuote, CreateCoupon, CreateOrder } from "@eduflow/contracts";
import { Prisma } from "../../../generated/prisma/client";
import { PrismaService } from "../../../prisma";
import { CertificateQueue } from "../../certificates";
import { grantEnrollment } from "../../learning";
import { orderConfirmed } from "../../notifications";
import { schedulePayout } from "../../settlements";
import { CommerceError, CommerceRepository, calculateQuote, couponActive, paymentUnavailable, type PaymentEvent } from "../domain/commerce";

const include = {
  course: { select: { slug: true } },
  enrollment: { select: { accessUntil: true, revokedAt: true } },
  refund: { select: { status: true } },
} as const;
const unavailable = () => new CommerceError("COURSE_UNAVAILABLE", "Curso indisponível para compra.");
const missing = () => new CommerceError("ORDER_NOT_FOUND", "Pedido não encontrado.");
const invalidCoupon = () => new CommerceError("COUPON_INVALID", "Cupom inválido, expirado ou sem usos disponíveis.");

async function quote(db: Prisma.TransactionClient, input: CheckoutQuote, lock: boolean) {
  if (lock) await db.$queryRaw`SELECT id FROM courses WHERE slug = ${input.slug} FOR SHARE`;
  const course = await db.course.findFirst({
    where: { slug: input.slug, status: "PUBLISHED" },
    select: { id: true, title: true, priceCents: true, ownerId: true },
  });
  if (!course || course.priceCents === null) throw unavailable();
  let coupon = null;
  if (input.coupon) {
    if (lock) await db.$queryRaw`SELECT id FROM coupons WHERE course_id = ${course.id}::uuid AND code = ${input.coupon} FOR UPDATE`;
    coupon = await db.coupon.findUnique({ where: { courseId_code: { courseId: course.id, code: input.coupon } } });
    if (!coupon || !couponActive(coupon, new Date())) throw invalidCoupon();
  }
  return { course, pricing: calculateQuote(course.priceCents, coupon) };
}

async function ownerCourse(db: Prisma.TransactionClient, id: string, ownerId: string) {
  const course = await db.course.findFirst({ where: { id, ownerId }, select: { id: true } });
  if (!course) throw new CommerceError("COURSE_UNAVAILABLE", "Curso não encontrado.");
}

async function lockedOrder(db: Prisma.TransactionClient, id: string) {
  await db.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
  return db.order.findUnique({ where: { id }, include });
}

async function closeCanceled(db: Prisma.TransactionClient, id: string, couponId: string | null, stripeIntentId: string | null) {
  if (couponId) await db.coupon.update({ where: { id: couponId }, data: { used: { decrement: 1 } } });
  return db.order.update({
    where: { id }, data: { status: "CANCELED", canceledAt: new Date(), openKey: null, stripeIntentId }, include,
  });
}

@Injectable()
export class PrismaCommerceRepository extends CommerceRepository {
  private readonly logger = new Logger(PrismaCommerceRepository.name);
  constructor(@Inject(PrismaService) private readonly db: PrismaService, @Inject(CertificateQueue) private readonly certificates: CertificateQueue) { super(); }

  async coupons(courseId: string, ownerId: string) {
    await ownerCourse(this.db, courseId, ownerId);
    return this.db.coupon.findMany({ where: { courseId }, orderBy: [{ createdAt: "desc" }, { id: "asc" }] });
  }

  async createCoupon(courseId: string, ownerId: string, input: CreateCoupon) {
    await ownerCourse(this.db, courseId, ownerId);
    const expiresAt = input.expiresAt && new Date(input.expiresAt);
    if (expiresAt && expiresAt <= new Date()) throw invalidCoupon();
    try {
      return await this.db.coupon.create({ data: { ...input, courseId, expiresAt: expiresAt || undefined } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new CommerceError("CHECKOUT_CONFLICT", "Já existe um cupom com esse código neste curso.");
      }
      throw error;
    }
  }

  async quote(input: CheckoutQuote) {
    return (await quote(this.db, input, false)).pricing;
  }

  async start(buyerId: string, idempotencyKey: string, input: CreateOrder, paymentsEnabled: boolean) {
    const { order, certificateEnrollmentId } = await this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM users WHERE id = ${buyerId}::uuid FOR NO KEY UPDATE`;
      if (!await db.user.findFirst({ where: { id: buyerId, blockedAt: null }, select: { id: true } })) {
        throw new CommerceError("CHECKOUT_CONFLICT", "A conta não pode iniciar pedidos.");
      }
      const requestFingerprint = JSON.stringify([input.slug, input.coupon ?? null, input.method]);
      const existing = await db.order.findUnique({ where: { buyerId_idempotencyKey: { buyerId, idempotencyKey } }, include });
      if (existing) {
        if (existing.requestFingerprint !== requestFingerprint) throw new CommerceError("CHECKOUT_CONFLICT", "Esta tentativa já foi usada para outro pedido.");
        return { order: existing };
      }
      const { course, pricing } = await quote(db, input, true);
      const now = new Date();
      const openKey = `${buyerId}/${course.id}`;
      const [pending, enrollment] = await Promise.all([
        db.order.findUnique({ where: { openKey }, select: { id: true } }),
        db.enrollment.findFirst({ where: { userId: buyerId, courseId: course.id, revokedAt: null, accessUntil: { gt: now } }, select: { id: true } }),
      ]);
      if (pending) throw new CommerceError("CHECKOUT_CONFLICT", "Já existe um pedido pendente para este curso. Abra Meus pedidos para continuar ou cancelá-lo.");
      if (await db.courseSubscription.findUnique({ where: { openKey }, select: { id: true } })) {
        throw new CommerceError("CHECKOUT_CONFLICT", "Já existe uma assinatura ou tentativa de assinatura para este curso.");
      }
      if (enrollment) throw new CommerceError("CHECKOUT_CONFLICT", "Você já tem acesso a este curso em Meus cursos.");

      const free = pricing.totalCents === 0;
      if (!free && input.method === "FREE") throw new CommerceError("CHECKOUT_CONFLICT", "Escolha Pix ou cartão para este pedido.");
      if (!free && !paymentsEnabled) throw paymentUnavailable();
      if (pricing.couponId) await db.coupon.update({ where: { id: pricing.couponId }, data: { used: { increment: 1 } } });
      const order = await db.order.create({
        data: {
          buyerId, courseId: course.id, instructorId: course.ownerId, courseTitle: course.title, couponId: pricing.couponId,
          originalCents: pricing.originalCents, discountCents: pricing.discountCents, totalCents: pricing.totalCents,
          idempotencyKey, requestFingerprint, method: free ? "FREE" : input.method, status: free ? "FREE" : "PENDING",
          openKey: free ? null : openKey, confirmedAt: free ? now : null,
          expiresAt: free ? null : new Date(now.getTime() + (input.method === "PIX" ? 30 : 120) * 60_000),
        },
        include,
      });
      if (!free) return { order };
      const { enrollment: created, restoredCompletion } = await grantEnrollment(db, order, now);
      await orderConfirmed(db, order);
      return { order: { ...order, enrollment: created }, certificateEnrollmentId: restoredCompletion ? created.id : undefined };
    });
    if (certificateEnrollmentId) await this.certificates.dispatch(certificateEnrollmentId);
    return order;
  }

  orders(buyerId: string) {
    return this.db.order.findMany({ where: { buyerId }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], include });
  }

  async order(id: string, buyerId: string) {
    const order = await this.db.order.findFirst({ where: { id, buyerId }, include });
    if (!order) throw missing();
    return order;
  }

  bindIntent(id: string, stripeIntentId: string) {
    return this.db.$transaction(async (db) => {
      const order = await lockedOrder(db, id);
      if (!order) throw missing();
      if (order.stripeIntentId && order.stripeIntentId !== stripeIntentId) {
        throw new CommerceError("CHECKOUT_CONFLICT", "O pedido já tem outro pagamento associado.");
      }
      if (order.status !== "PENDING") return order;
      return db.order.update({ where: { id }, data: { stripeIntentId }, include });
    });
  }

  async process(event: PaymentEvent, confirmedAt: Date) {
    const certificateEnrollmentId = await this.db.$transaction(async (db) => {
      const saved = await db.stripeEvent.createMany({ data: { id: event.id }, skipDuplicates: true });
      if (!saved.count) return;

      const order = await lockedOrder(db, event.orderId);
      if (!order || order.status !== "PENDING") return;
      if ((order.stripeIntentId && order.stripeIntentId !== event.intentId)
        || event.currency !== "brl" || event.amount !== order.totalCents) {
        this.logger.warn(`Confirmação Stripe incompatível com o pedido ${order.id}.`);
        return;
      }
      if (event.outcome === "CANCELED") {
        await closeCanceled(db, order.id, order.couponId, event.intentId);
        return;
      }
      if (event.outcome === "FAILED") {
        const paymentFailedAt = event.occurredAt ? new Date(event.occurredAt * 1000) : confirmedAt;
        if (!order.paymentFailedAt || order.paymentFailedAt < paymentFailedAt) {
          await db.order.update({ where: { id: order.id }, data: { stripeIntentId: event.intentId, paymentFailedAt } });
        }
        return;
      }

      await db.order.update({
        where: { id: order.id },
        data: { status: "PAID", stripeIntentId: event.intentId, openKey: null, confirmedAt },
      });
      const { enrollment, restoredCompletion } = await grantEnrollment(db, order, confirmedAt);
      await schedulePayout(db, order, confirmedAt);
      await orderConfirmed(db, order);
      return restoredCompletion ? enrollment.id : undefined;
    });
    if (certificateEnrollmentId) await this.certificates.dispatch(certificateEnrollmentId);
  }

  cancel(id: string, intentId: string | null) {
    return this.db.$transaction(async (db) => {
      const order = await lockedOrder(db, id);
      if (!order) throw missing();
      if (order.status !== "PENDING") return order;
      if (order.stripeIntentId !== intentId) throw new CommerceError("CHECKOUT_CONFLICT", "Pagamento associado divergente.");
      return closeCanceled(db, order.id, order.couponId, intentId);
    });
  }

  expired(now: Date) {
    return this.db.order.findMany({
      where: { status: "PENDING", expiresAt: { lte: now } }, orderBy: { expiresAt: "asc" }, take: 50, include,
    });
  }
}
