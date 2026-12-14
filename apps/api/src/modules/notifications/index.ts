import { Controller, Get, Inject, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Query, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import type { NotificationInboxDto, SessionUser } from "@eduflow/contracts";
import { validated } from "../../http-validation";
import { PrismaService } from "../../prisma";
import { CurrentUser, IdentityModule, SessionGuard } from "../identity";
import { NotificationDelivery } from "./delivery";

const pageSize = 20;

@ApiTags("Notificações")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@Controller("me/notifications")
class NotificationsController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get("unread")
  async unread(@CurrentUser() user: SessionUser) {
    return { unread: await this.db.notification.count({ where: { userId: user.id, readAt: null } }) };
  }

  @Get()
  async list(
    @CurrentUser() user: SessionUser,
    @Query("cursor") input: unknown,
    @Query("status") status: unknown,
  ): Promise<NotificationInboxDto> {
    const id = validated(z.uuid().optional(), input);
    const onlyUnread = validated(z.literal("unread").optional(), status) === "unread";
    const userId = user.id;
    return this.db.$transaction(async (db) => {
      const cursor = id ? await db.notification.findFirst({
        where: { id, userId }, select: { createdAt: true },
      }) : null;
      if (id && !cursor) throw new NotFoundException("Página de notificações não encontrada.");
      const items = await db.notification.findMany({
        where: { userId, ...(onlyUnread && { readAt: null }), ...(cursor && { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: id } }] }) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: pageSize + 1,
        select: { id: true, kind: true, title: true, message: true, href: true, createdAt: true, readAt: true },
      });
      const unread = await db.notification.count({ where: { userId, readAt: null } });
      return { items: items.slice(0, pageSize).map((item) => ({ ...item, createdAt: item.createdAt.toISOString(), readAt: item.readAt?.toISOString() ?? null })),
        unread, nextCursor: items.length > pageSize ? items[pageSize - 1]!.id : null };
    }, { isolationLevel: "RepeatableRead" });
  }

  @Patch("read-all")
  async markAll(@CurrentUser() user: SessionUser) {
    const now = new Date();
    await this.db.notification.updateMany({ where: { userId: user.id, readAt: null, createdAt: { lte: now } }, data: { readAt: now } });
    return this.unread(user);
  }

  @Patch(":id/read")
  async mark(@CurrentUser() user: SessionUser, @Param("id", ParseUUIDPipe) id: string) {
    const userId = user.id;
    const { count } = await this.db.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
    if (!count && !await this.db.notification.findFirst({ where: { id, userId }, select: { id: true } })) {
      throw new NotFoundException("Notificação não encontrada.");
    }
    return this.unread(user);
  }
}

@Module({ imports: [IdentityModule], controllers: [NotificationsController],
  providers: [NotificationDelivery], exports: [NotificationDelivery] })
export class NotificationsModule {}

export { NotificationDelivery };
export { applicationDecided, applicationEventKey, certificateIssued, courseReviewed, orderConfirmed, orderNotificationKey, refundChanged } from "./events";
