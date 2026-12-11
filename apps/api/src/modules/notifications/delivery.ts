import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import nodemailer from "nodemailer";
import { z } from "zod";
import { API_CONFIG, type ApiConfig } from "../../config";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma";

@Injectable()
export class NotificationDelivery implements OnModuleInit, OnModuleDestroy {
  private readonly smtp;
  private readonly logger = new Logger(NotificationDelivery.name);
  private current?: Promise<void>;
  private timer?: ReturnType<typeof setInterval>;

  constructor(@Inject(PrismaService) private readonly db: PrismaService, @Inject(API_CONFIG) private readonly config: ApiConfig) {
    this.smtp = nodemailer.createTransport({ url: config.SMTP_URL, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000 });
  }

  onModuleInit() {
    this.timer = setInterval(() => {
      this.current ??= Promise.allSettled(Array.from({ length: 3 }, () => this.deliver()))
        .then((outcomes) => {
          if (outcomes.some(({ status }) => status === "rejected")) this.logger.warn("A fila de notificações será consultada novamente.");
        }).finally(() => { this.current = undefined; });
    }, this.config.NODE_ENV === "test" ? 350 : 3000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.current;
    this.smtp.close();
  }

  async deliver(eventKey?: string) {
    try {
      return await this.db.$transaction(async (db) => {
        const [candidate] = await db.$queryRaw<{ id: string }[]>`
          SELECT id FROM notifications
          WHERE next_attempt_at <= NOW() AND sent_at IS NULL
          ${eventKey ? Prisma.sql`AND event_key = ${eventKey}` : Prisma.empty}
          ORDER BY next_attempt_at, id LIMIT 1 FOR UPDATE ${eventKey ? Prisma.empty : Prisma.sql`SKIP LOCKED`}
        `;
        if (!candidate) {
          return eventKey ? Boolean((await db.notification.findUnique({ where: { eventKey }, select: { sentAt: true } }))?.sentAt) : false;
        }
        const item = await db.notification.findUniqueOrThrow({ where: { id: candidate.id }, include: { user: { select: { email: true } } } });
        if (!item.mailSubject) return false;
        const origin = new URL(this.config.WEB_ORIGIN);
        try {
          const recipient = z.email().parse(item.user.email);
          const delivery = await this.smtp.sendMail({
            from: this.config.EMAIL_FROM,
            to: { name: "", address: recipient },
            subject: item.mailSubject,
            messageId: `<notification-${item.id}${item.deliveryVersion ? `-${item.deliveryVersion}` : ""}@${origin.hostname}>`,
            text: `${item.message}\n\nAcompanhe no EduFlow: ${new URL(item.href, origin).href}`,
          });
          if (!delivery.accepted.length) throw new Error("Mensagem não aceita pelo SMTP.");
        } catch {
          const retry = Math.min(3600_000, 30_000 * 2 ** Math.min(item.attempts, 7));
          await db.notification.update({ where: { id: item.id }, data: {
            attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + retry),
          } });
          this.logger.warn(`Entrega de ${item.kind} pendente. A notificação ${item.id} será reenviada.`);
          return false;
        }
        const sentAt = new Date();
        await db.notification.update({ where: { id: item.id }, data: { sentAt, nextAttemptAt: null, attempts: { increment: 1 } } });
        if (item.kind === "REFUND_CONFIRMED" && item.referenceId) {
          await db.refund.updateMany({ where: { id: item.referenceId, notifiedAt: null }, data: { notifiedAt: sentAt } });
        }
        return true;
      }, { timeout: 35_000, maxWait: 6000 });
    } catch {
      this.logger.warn("A entrega de notificação será retomada pela fila.");
      return false;
    }
  }
}
