import { ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { z } from "zod";
import type { AdminOrderDetailDto, AdminOrderDto, AdminOrdersQuery, AdminPageDto, AdminUserDto, AdminUsersQuery, Role } from "@eduflow/contracts";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma";
import { orderConfirmed, orderNotificationKey } from "../notifications";

const pageSize = 20;
const buyer = { select: { name: true, email: true } } as const;
const people = { id: true, name: true, email: true, role: true, blockedAt: true, createdAt: true } as const;
const iso = (value: Date | null) => value?.toISOString() ?? null;
const contains = (term: string) => ({ contains: term.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const });

function userDto(user: Prisma.UserGetPayload<{ select: typeof people }>): AdminUserDto {
  return { ...user, blockedAt: iso(user.blockedAt), createdAt: user.createdAt.toISOString() };
}

function orderDto(order: Prisma.OrderGetPayload<{ include: { buyer: typeof buyer } }>): AdminOrderDto {
  const { id, buyer, courseTitle, method, totalCents, createdAt, status, paymentFailedAt } = order;
  return { id, buyer, course: courseTitle, method, totalCents, createdAt: createdAt.toISOString(),
    status: status === "PENDING" && paymentFailedAt ? "DECLINED" : status };
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async users({ page, q, role, status }: AdminUsersQuery): Promise<AdminPageDto<AdminUserDto>> {
    const term = q && contains(q);
    const where: Prisma.UserWhereInput = {
      role, erasedAt: null, ...(status && { blockedAt: status === "ACTIVE" ? null : { not: null } }),
      ...(term && { OR: [{ name: term }, { email: term }] }),
    };
    const [items, total] = await this.db.$transaction([
      this.db.user.findMany({ where, select: people, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize, take: pageSize }),
      this.db.user.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    return { items: items.map(userDto), total, page, pageSize };
  }

  async updateUser(actorId: string, id: string, change: { role: Role } | { block: boolean }) {
    if (actorId === id) throw new ConflictException("Outra conta administradora deve alterar seu próprio acesso.");
    const result = await this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM users WHERE id IN (${actorId}::uuid, ${id}::uuid) ORDER BY id FOR UPDATE`;
      const actor = await db.user.findUnique({ where: { id: actorId, blockedAt: null }, select: { role: true } });
      if (actor?.role !== "ADMIN") throw new ForbiddenException("Acesso administrativo necessário.");
      const target = await db.user.findUnique({ where: { id, erasedAt: null }, select: people });
      if (!target) throw new NotFoundException("Usuário não encontrado.");
      if ("role" in change && target.blockedAt) throw new ConflictException("Reative a conta antes de alterar seu perfil.");
      if ("block" in change && change.block && target.role === "ADMIN") {
        throw new ConflictException("Altere o perfil da conta antes de bloquear um administrador.");
      }
      const data = "role" in change ? { role: change.role } : { blockedAt: change.block ? new Date() : null };
      const same = "role" in change ? change.role === target.role : change.block === Boolean(target.blockedAt);
      if (same) return { user: target, changed: false };
      const user = await db.user.update({ where: { id }, data, select: people });
      await db.session.deleteMany({ where: { userId: id } });
      return { user, changed: true };
    });
    if (result.changed) this.logger.log(`Conta ${id} alterada por ${actorId}: ${"role" in change ? change.role : change.block ? "bloqueada" : "reativada"}.`);
    return userDto(result.user);
  }

  async orders({ page, q, status, method, from, to }: AdminOrdersQuery): Promise<AdminPageDto<AdminOrderDto>> {
    const search = q && contains(q);
    const id = z.uuid().safeParse(q);
    const [range] = from || to ? await this.db.$queryRaw<{ start: Date | null; end: Date | null }[]>`
      SELECT ${from ?? null}::date::timestamp AT TIME ZONE 'America/Sao_Paulo' AS start,
        (${to ?? null}::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo' AS "end"
    ` : [];
    const where: Prisma.OrderWhereInput = {
      method, status: status === "DECLINED" ? "PENDING" : status,
      ...(status === "DECLINED" ? { paymentFailedAt: { not: null } } : status === "PENDING" ? { paymentFailedAt: null } : {}),
      ...(range && { createdAt: { gte: range.start ?? undefined, lt: range.end ?? undefined } }),
      ...(search && { OR: [{ buyer: { name: search } }, { buyer: { email: search } }, { courseTitle: search },
        { stripeIntentId: search }, ...(id.success ? [{ id: id.data }] : [])] }),
    };
    const [items, total] = await this.db.$transaction([
      this.db.order.findMany({ where, include: { buyer }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: pageSize, skip: (page - 1) * pageSize }),
      this.db.order.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    return { items: items.map(orderDto), total, page, pageSize };
  }

  async order(id: string): Promise<AdminOrderDetailDto> {
    const order = await this.db.order.findUnique({ where: { id }, include: {
      buyer, coupon: { select: { code: true } },
      enrollment: { select: { enrolledAt: true, accessUntil: true, revokedAt: true } },
      refund: { select: { status: true, requestedAt: true, resolvedAt: true } },
    } });
    if (!order) throw new NotFoundException("Pedido não encontrado.");
    const receipt = await this.db.notification.findUnique({
      where: { eventKey: orderNotificationKey(id) }, select: { sentAt: true, nextAttemptAt: true },
    });
    const { enrollment, refund } = order;
    return {
      ...orderDto(order), originalCents: order.originalCents, discountCents: order.discountCents,
      coupon: order.coupon?.code ?? null, stripeIntentId: order.stripeIntentId, confirmedAt: iso(order.confirmedAt),
      expiresAt: iso(order.expiresAt), paymentFailedAt: iso(order.paymentFailedAt), canceledAt: iso(order.canceledAt),
      enrollment: enrollment && { ...enrollment, enrolledAt: enrollment.enrolledAt.toISOString(),
        accessUntil: enrollment.accessUntil.toISOString(), revokedAt: iso(enrollment.revokedAt) },
      refund: refund && { ...refund, requestedAt: refund.requestedAt.toISOString(), resolvedAt: iso(refund.resolvedAt) },
      receipt: receipt && { sentAt: iso(receipt.sentAt), pending: Boolean(receipt.nextAttemptAt) },
    };
  }

  async resendReceipt(id: string) {
    return this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
      const order = await db.order.findUnique({ where: { id }, include: { course: { select: { slug: true } } } });
      if (!order) throw new NotFoundException("Pedido não encontrado.");
      if (!["PAID", "FREE"].includes(order.status)) throw new ConflictException("O pedido precisa estar confirmado para reenviar seu comprovante.");
      await orderConfirmed(db, order);
      await db.$queryRaw`SELECT id FROM notifications WHERE event_key = ${orderNotificationKey(id)} FOR UPDATE`;
      const notice = await db.notification.findUnique({ where: { eventKey: orderNotificationKey(id) } });
      if (!notice) throw new ConflictException("O titular do pedido não possui uma conta apta a receber o comprovante.");
      if (notice.sentAt) {
        if (notice.deliveryVersion > 0 && Date.now() - notice.sentAt.getTime() < 60_000) return { queued: false };
        await db.notification.update({ where: { id: notice.id }, data: {
          sentAt: null, nextAttemptAt: new Date(), attempts: 0, deliveryVersion: { increment: 1 },
        } });
      }
      return { queued: true };
    }, { timeout: 20_000 });
  }
}
