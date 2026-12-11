import { ConflictException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { PayoutDto, RefundDto, RefundRequest } from "@eduflow/contracts";
import { API_CONFIG, type ApiConfig } from "../../config";
import { Prisma, type RefundStatus } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma";
import { stripeClient } from "../../stripe-client";
import { revokeCertificate } from "../certificates";
import { revokeEnrollment } from "../learning";
import { refundChanged } from "../notifications";
import { DAY, transferGroup } from "./infrastructure/schedule-payout";

const refundInclude = { order: { include: { course: { select: { slug: true } } } } } satisfies Prisma.RefundInclude;
const payoutInclude = { order: true, instructor: { select: { name: true, connectAccountId: true } } } satisfies Prisma.PayoutInclude;
const retryAt = () => new Date(Date.now() + 60_000);
const activeRefund = ["REQUESTED", "APPROVED", "PROCESSING", "COMPLETED", "FAILED"];

function refundDto(refund: Prisma.RefundGetPayload<{ include: typeof refundInclude }>): RefundDto {
  const { id, orderId, status, reason, details, note, automatic, progress, requestedAt, resolvedAt, order } = refund;
  return { id, orderId, status, reason, details, note, automatic, progress, requestedAt: requestedAt.toISOString(),
    resolvedAt: resolvedAt?.toISOString() ?? null, slug: order.course.slug, course: order.courseTitle, amountCents: order.totalCents };
}

function payoutDto(payout: Prisma.PayoutGetPayload<{ include: typeof payoutInclude }>): PayoutDto {
  const { id, orderId, status, grossCents, platformFeeCents, gatewayFeeCents, netCents, scheduledFor, transferredAt, issue } = payout;
  return { id, orderId, status, grossCents, platformFeeCents, gatewayFeeCents, netCents, issue,
    course: payout.order.courseTitle, instructor: payout.instructor.name, scheduledFor: scheduledFor.toISOString(),
    transferredAt: transferredAt?.toISOString() ?? null };
}

@Injectable()
export class SettlementService {
  private readonly stripe;
  private readonly logger = new Logger(SettlementService.name);

  constructor(@Inject(PrismaService) private readonly db: PrismaService, @Inject(API_CONFIG) config: ApiConfig) {
    this.stripe = stripeClient(config);
  }

  private locked<T>(orderId: string, work: (db: Prisma.TransactionClient) => Promise<T>) {
    return this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      return work(db);
    }, { timeout: 110_000, maxWait: 10_000 });
  }

  async request(orderId: string, buyerId: string, input: RefundRequest) {
    if (!this.stripe) throw new ServiceUnavailableException("Estornos indisponíveis no momento.");
    return this.locked(orderId, async (db) => {
      const order = await db.order.findFirst({ where: { id: orderId, buyerId }, include: { refund: true, enrollment: true } });
      if (!order) throw new NotFoundException("Pedido não encontrado.");
      if (order.refund) return refundDto(await db.refund.findUniqueOrThrow({ where: { orderId }, include: refundInclude }));
      if (order.status !== "PAID" || !order.stripeIntentId || !order.confirmedAt || !order.enrollment) {
        throw new ConflictException("Este pedido não possui um pagamento reembolsável.");
      }
      await db.$queryRaw`SELECT id FROM enrollments WHERE id = ${order.enrollment.id}::uuid FOR UPDATE`;
      const lessons = { module: { courseId: order.courseId } };
      const [total, completed] = await Promise.all([
        db.lesson.count({ where: lessons }),
        db.lessonProgress.count({ where: { enrollmentId: order.enrollment.id, lesson: lessons } }),
      ]);
      const now = new Date();
      const progress = total ? Math.floor(100 * completed / total) : 0;
      const automatic = now.getTime() <= order.confirmedAt.getTime() + 7 * DAY && progress < 30;
      const refund = await db.refund.create({
        data: { orderId, ...input, automatic, progress, status: automatic ? "APPROVED" : "REQUESTED", requestedAt: now, nextAttemptAt: now },
        include: refundInclude,
      });
      await db.order.update({ where: { id: orderId }, data: { status: "REFUND_REQUESTED" } });
      await refundChanged(db, refund, order, "REQUESTED");
      return refundDto(refund);
    });
  }

  async refund(orderId: string, buyerId: string) {
    const refund = await this.db.refund.findFirst({ where: { orderId, order: { buyerId } }, include: refundInclude });
    if (!refund) throw new NotFoundException("Reembolso não encontrado.");
    return refundDto(refund);
  }

  async refunds() {
    const rows = await this.db.refund.findMany({ orderBy: { requestedAt: "desc" }, include: refundInclude });
    return rows.map(refundDto);
  }

  async decide(id: string, reviewerId: string, approve: boolean, note?: string) {
    const first = await this.db.refund.findUnique({ where: { id }, select: { orderId: true } });
    if (!first) throw new NotFoundException("Reembolso não encontrado.");
    return this.locked(first.orderId, async (db) => {
      const refund = await db.refund.findUniqueOrThrow({ where: { id } });
      if (!["REQUESTED", "FAILED"].includes(refund.status)) {
        throw new ConflictException("Este reembolso já foi analisado.");
      }
      const status: RefundStatus = approve ? "APPROVED" : "REJECTED";
      const now = new Date();
      const updated = await db.refund.update({ where: { id }, data: {
        status, reviewerId, note: note ?? null, resolvedAt: approve ? null : now, nextAttemptAt: now,
        ...(approve && refund.status === "FAILED" && { attempt: { increment: 1 }, stripeRefundId: null }),
      }, include: refundInclude });
      await db.order.update({ where: { id: first.orderId }, data: { status: approve ? "REFUND_REQUESTED" : "PAID" } });
      if (!approve) await db.payout.updateMany({
        where: { orderId: first.orderId, status: { in: ["SCHEDULED", "PROCESSING"] } },
        data: { nextAttemptAt: now, issue: null },
      });
      if (!approve) await refundChanged(db, updated, updated.order, "REJECTED", note);
      return refundDto(updated);
    });
  }

  async payouts(instructorId?: string) {
    const rows = await this.db.payout.findMany({
      where: { instructorId }, orderBy: { scheduledFor: "desc" }, include: payoutInclude,
    });
    return rows.map(payoutDto);
  }

  async connectInstructors() {
    return (await this.db.user.findMany({ where: { role: "INSTRUCTOR" }, orderBy: { name: "asc" },
      select: { id: true, name: true, connectAccountId: true } }))
      .map(({ id, name, connectAccountId }) => ({ id, name, accountId: connectAccountId }));
  }

  async linkAccount(id: string, accountId: string) {
    if (!this.stripe) throw new ServiceUnavailableException("Stripe Connect indisponível.");
    const instructor = await this.db.user.findFirst({ where: { id, role: "INSTRUCTOR" }, select: { id: true } });
    if (!instructor) throw new NotFoundException("Instrutor não encontrado.");
    try {
      const account = await this.stripe.accounts.retrieve(accountId);
      if (account.country !== "BR" || account.capabilities?.transfers !== "active") {
        throw new ConflictException("A conta precisa estar no Brasil e ativa para transferências.");
      }
      await this.db.user.update({ where: { id }, data: { connectAccountId: accountId } });
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      throw new ConflictException("Não foi possível vincular a conta Connect a este instrutor.");
    }
    return { id, accountId };
  }

  async sweep() {
    if (!this.stripe) return;
    const now = new Date();
    const refunds = await this.db.refund.findMany({
      where: { status: { in: ["APPROVED", "PROCESSING"] }, nextAttemptAt: { lte: now } },
      orderBy: { nextAttemptAt: "asc" }, take: 5, select: { orderId: true },
    });
    await this.processBatch(refunds, (id) => this.processRefund(id));
    const payouts = await this.db.payout.findMany({
      where: { status: { in: ["SCHEDULED", "PROCESSING", "REVERSAL_PENDING"] }, scheduledFor: { lte: now }, nextAttemptAt: { lte: now } },
      orderBy: { nextAttemptAt: "asc" }, take: 5, select: { orderId: true },
    });
    await this.processBatch(payouts, (id) => this.processPayout(id));
  }

  private async processBatch(rows: { orderId: string }[], process: (id: string) => Promise<void>) {
    await Promise.all(rows.map(({ orderId }) => process(orderId).catch(() => {
      this.logger.warn(`A conciliação financeira do pedido ${orderId} será repetida.`);
    })));
  }

  async processRefund(orderId: string, notify = false) {
    const stripe = this.stripe;
    if (!stripe) return;
    await this.locked(orderId, async (db) => {
      const entry = await db.refund.findUnique({ where: { orderId }, include: { order: true } });
      if (!entry?.order.stripeIntentId || !["APPROVED", "PROCESSING"].includes(entry.status)
        || (!notify && entry.nextAttemptAt > new Date())) return;
      const intent = entry.order.stripeIntentId;
      const operation = `eduflow-refund-${entry.id}-${entry.attempt}`;
      const attemptedAt = new Date();
      let refund;
      try {
        if (entry.stripeRefundId) {
          refund = await stripe.refunds.retrieve(entry.stripeRefundId);
        } else {
          for await (const candidate of stripe.refunds.list({ payment_intent: intent, limit: 100 })) {
            if (candidate.metadata?.operation === operation) { refund = candidate; break; }
          }
          refund ??= await stripe.refunds.create({
            payment_intent: intent, amount: entry.order.totalCents,
            metadata: { operation, orderId },
          }, { idempotencyKey: operation });
        }
      } catch {
        await db.refund.update({ where: { orderId }, data: { status: "PROCESSING", attemptedAt, nextAttemptAt: retryAt() } });
        return;
      }
      const valid = refund.payment_intent === intent && refund.amount === entry.order.totalCents && refund.currency === "brl";
      const done = valid && refund.status === "succeeded";
      const failed = valid && ["failed", "canceled"].includes(refund.status ?? "");
      if (!valid) throw new Error(`Reembolso Stripe incompatível com o pedido ${orderId}.`);
      await db.refund.update({ where: { orderId }, data: {
        stripeRefundId: refund.id, status: done ? "COMPLETED" : failed ? "FAILED" : "PROCESSING",
        attemptedAt, nextAttemptAt: done ? attemptedAt : retryAt(), resolvedAt: done || failed ? attemptedAt : null,
      } });
      if (failed) {
        await db.order.update({ where: { id: orderId }, data: { status: "PAID" } });
        await refundChanged(db, entry, entry.order, "FAILED");
      }
      if (!done) return;
      await db.order.update({ where: { id: orderId }, data: { status: "REFUNDED" } });
      await revokeEnrollment(db, orderId, attemptedAt);
      await revokeCertificate(db, orderId, attemptedAt);
      await refundChanged(db, entry, entry.order, "COMPLETED");
      await db.payout.updateMany({ where: { orderId, status: "SCHEDULED" }, data: { status: "CANCELED", issue: null } });
      await db.payout.updateMany({ where: { orderId, status: { in: ["TRANSFERRED", "PROCESSING"] } },
        data: { status: "REVERSAL_PENDING", nextAttemptAt: attemptedAt } });
    });
  }

  private async processPayout(orderId: string) {
    const stripe = this.stripe;
    if (!stripe) return;
    await this.locked(orderId, async (db) => {
      const payout = await db.payout.findUnique({ where: { orderId }, include: {
        ...payoutInclude, order: { include: { refund: true } },
      } });
      const now = new Date();
      if (!payout || payout.scheduledFor > now || payout.nextAttemptAt > now
        || !["SCHEDULED", "PROCESSING", "REVERSAL_PENDING"].includes(payout.status)) return;
      const update = (data: Prisma.PayoutUpdateInput) => db.payout.update({ where: { orderId }, data });
      const attempt = { attemptedAt: now, nextAttemptAt: retryAt() };
      const reversing = payout.status === "REVERSAL_PENDING";
      const blocked = payout.order.status !== "PAID" || activeRefund.includes(payout.order.refund?.status ?? "");
      const group = transferGroup(orderId);
      try {
        if (payout.status === "SCHEDULED" && blocked) {
          await update({ ...attempt, issue: "Aguardando resolução do reembolso." });
          return;
        }
        const existing = payout.stripeTransferId ? await stripe.transfers.retrieve(payout.stripeTransferId)
          : (await stripe.transfers.list({ transfer_group: group, limit: 1 })).data[0];
        if (existing && (existing.currency !== "brl" || existing.metadata.orderId !== orderId)) {
          throw new Error("Transferência Stripe incompatível com o pedido.");
        }
        if (reversing) {
          if (!existing) {
            await update({ ...attempt, status: "CANCELED", issue: null });
            return;
          }
          const remaining = existing.amount - existing.amount_reversed;
          const reversal = remaining > 0 ? await stripe.transfers.createReversal(existing.id, { amount: remaining },
            { idempotencyKey: `eduflow-reverse-${orderId}-${existing.amount_reversed}` }) : null;
          await update({ ...attempt, status: "REVERSED", stripeTransferId: existing.id,
            stripeReversalId: reversal?.id, issue: null });
          return;
        }
        if (existing) {
          await update({ ...attempt, status: "TRANSFERRED", stripeTransferId: existing.id,
            transferredAt: new Date(existing.created * 1000), netCents: existing.amount,
            gatewayFeeCents: Number(existing.metadata.gatewayFeeCents), issue: null });
          return;
        }
        if (blocked) {
          await update({ ...attempt, issue: "Aguardando resolução do reembolso." });
          return;
        }
        const destination = payout.destination ?? payout.instructor.connectAccountId;
        if (!destination || !payout.order.stripeIntentId) {
          await update({ ...attempt, issue: "Instrutor sem conta Connect vinculada ou pagamento sem referência Stripe." });
          return;
        }
        const intent = await stripe.paymentIntents.retrieve(payout.order.stripeIntentId, {
          expand: ["latest_charge.balance_transaction"],
        });
        const charge = intent.latest_charge;
        const balance = charge && typeof charge !== "string" ? charge.balance_transaction : null;
        if (intent.status !== "succeeded" || intent.currency !== "brl" || (!payout.order.stripeInvoiceId && intent.metadata.orderId !== orderId)
          || !charge || typeof charge === "string" || !charge.paid || charge.refunded || charge.disputed
          || !balance || typeof balance === "string" || balance.currency !== "brl" || balance.amount !== payout.grossCents) {
          await update({ ...attempt, issue: "Cobrança ou taxa Stripe indisponível para repasse." });
          return;
        }
        const gatewayFeeCents = balance.fee;
        const netCents = Math.max(0, payout.grossCents - payout.platformFeeCents - gatewayFeeCents);
        if (!netCents) {
          await update({ ...attempt, status: "CANCELED", netCents, gatewayFeeCents, issue: "Venda sem saldo líquido para repasse." });
          return;
        }
        await update({ ...attempt, status: "PROCESSING", destination, netCents, gatewayFeeCents, stripeChargeId: charge.id });
        const transfer = await stripe.transfers.create({
          amount: netCents, currency: "brl", destination, source_transaction: charge.id, transfer_group: group,
          metadata: { orderId, gatewayFeeCents: String(gatewayFeeCents) },
        }, { idempotencyKey: `eduflow-transfer-${orderId}` });
        await update({ ...attempt, status: "TRANSFERRED", stripeTransferId: transfer.id,
          transferredAt: new Date(transfer.created * 1000), issue: null });
      } catch {
        await update({ ...attempt, issue: reversing ? "Reversão Stripe pendente de nova tentativa." : "Repasse Stripe pendente de nova tentativa." });
      }
    });
  }
}
