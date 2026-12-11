import { Body, Controller, Get, HttpCode, Inject, Module, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { AdminOrdersQuerySchema, AdminRoleSchema, AdminUsersQuerySchema, type SessionUser } from "@eduflow/contracts";
import { openApiBody, validated } from "../../http-validation";
import { CurrentUser, IdentityModule, RequireRoles, SessionGuard } from "../identity";
import { AdminService } from "./admin.service";

@ApiTags("Administração de usuários e pedidos")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@RequireRoles("ADMIN")
@Controller("admin")
class AdminController {
  constructor(@Inject(AdminService) private readonly admin: AdminService) {}

  @Get("users")
  users(@Query() query: unknown) { return this.admin.users(validated(AdminUsersQuerySchema, query)); }

  @Patch("users/:id/role")
  @openApiBody(AdminRoleSchema)
  role(@CurrentUser() actor: SessionUser, @Param("id", ParseUUIDPipe) id: string, @Body() input: unknown) {
    return this.admin.updateUser(actor.id, id, validated(AdminRoleSchema, input));
  }

  @Patch("users/:id/block")
  block(@CurrentUser() actor: SessionUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.admin.updateUser(actor.id, id, { block: true });
  }

  @Patch("users/:id/activate")
  activate(@CurrentUser() actor: SessionUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.admin.updateUser(actor.id, id, { block: false });
  }

  @Get("orders")
  orders(@Query() query: unknown) { return this.admin.orders(validated(AdminOrdersQuerySchema, query)); }

  @Get("orders/:id")
  order(@Param("id", ParseUUIDPipe) id: string) { return this.admin.order(id); }

  @Post("orders/:id/receipt")
  @HttpCode(202)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  receipt(@Param("id", ParseUUIDPipe) id: string) { return this.admin.resendReceipt(id); }
}

@Module({ imports: [IdentityModule], controllers: [AdminController], providers: [AdminService] })
export class AdminModule {}
