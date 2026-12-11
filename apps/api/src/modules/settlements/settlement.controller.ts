import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Put, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { ConnectAccountSchema, RefundRejectionSchema, RefundRequestSchema, type SessionUser } from "@eduflow/contracts";
import { validated } from "../../http-validation";
import { CurrentUser, RequireRoles, SessionGuard } from "../identity";
import { SettlementService } from "./settlement.service";

const uuid = new ParseUUIDPipe();

@ApiTags("Reembolsos e repasses")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@Controller()
export class SettlementController {
  constructor(@Inject(SettlementService) private readonly settlements: SettlementService) {}

  @Post("orders/:id/refund")
  @HttpCode(202)
  request(@CurrentUser() user: SessionUser, @Param("id", uuid) id: string, @Body() body: unknown) {
    return this.settlements.request(id, user.id, validated(RefundRequestSchema, body));
  }

  @Get("orders/:id/refund")
  refund(@CurrentUser() user: SessionUser, @Param("id", uuid) id: string) {
    return this.settlements.refund(id, user.id);
  }

  @Get("admin/refunds")
  @RequireRoles("ADMIN")
  refunds() { return this.settlements.refunds(); }

  @Post("admin/refunds/:id/approve")
  @RequireRoles("ADMIN")
  @HttpCode(200)
  approve(@Param("id", uuid) id: string, @CurrentUser() user: SessionUser) { return this.settlements.decide(id, user.id, true); }

  @Post("admin/refunds/:id/reject")
  @RequireRoles("ADMIN")
  @HttpCode(200)
  reject(@Param("id", uuid) id: string, @CurrentUser() user: SessionUser, @Body() body: unknown) {
    return this.settlements.decide(id, user.id, false, validated(RefundRejectionSchema, body).note);
  }

  @Get("admin/payouts")
  @RequireRoles("ADMIN")
  payouts() { return this.settlements.payouts(); }

  @Get("me/payouts")
  @RequireRoles("INSTRUCTOR")
  myPayouts(@CurrentUser() user: SessionUser) { return this.settlements.payouts(user.id); }

  @Get("admin/connect-accounts")
  @RequireRoles("ADMIN")
  instructors() { return this.settlements.connectInstructors(); }

  @Put("admin/connect-accounts/:id")
  @RequireRoles("ADMIN")
  link(@Param("id", uuid) id: string, @Body() body: unknown) {
    return this.settlements.linkAccount(id, validated(ConnectAccountSchema, body).accountId);
  }
}
