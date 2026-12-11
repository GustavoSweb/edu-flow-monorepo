import { Body, Controller, Get, Headers, HttpCode, Inject, Param, ParseUUIDPipe, Post, Req, UseGuards, type RawBodyRequest } from "@nestjs/common";
import { ApiCookieAuth, ApiHeader, ApiTags } from "@nestjs/swagger";
import { SkipThrottle, Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { CheckoutQuoteSchema, CreateCouponSchema, CreateOrderSchema, StartSubscriptionSchema, type SessionUser } from "@eduflow/contracts";
import { z } from "zod";
import { openApiBody, validated } from "../../../http-validation";
import { CurrentUser, RequireRoles, SessionGuard } from "../../identity";
import { CommerceService } from "../application/commerce.service";
import { SubscriptionsService } from "../application/subscriptions.service";
import { CommerceError } from "../domain/commerce";
import { PaymentQueue } from "../infrastructure/payment.queue";

const uuid = new ParseUUIDPipe();

@ApiTags("Assinaturas")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@RequireRoles("STUDENT", "INSTRUCTOR")
@Controller("subscriptions")
export class SubscriptionController {
  constructor(@Inject(SubscriptionsService) private readonly subscriptions: SubscriptionsService) {}

  @Get()
  list(@CurrentUser() user: SessionUser) { return this.subscriptions.list(user.id); }

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  @openApiBody(StartSubscriptionSchema)
  start(@CurrentUser() user: SessionUser, @Body() input: unknown) {
    return this.subscriptions.start(user.id, validated(StartSubscriptionSchema, input).slug);
  }

  @Post(":id/cancel")
  @HttpCode(200)
  cancel(@CurrentUser() user: SessionUser, @Param("id", uuid) id: string) {
    return this.subscriptions.cancel(user.id, id);
  }
}

@ApiTags("Cupons")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@RequireRoles("INSTRUCTOR")
@Controller("instructor/courses/:courseId/coupons")
export class CourseCouponController {
  constructor(@Inject(CommerceService) private readonly commerce: CommerceService) {}

  @Get()
  list(@CurrentUser() user: SessionUser, @Param("courseId", uuid) courseId: string) {
    return this.commerce.coupons(courseId, user.id);
  }

  @Post()
  @openApiBody(CreateCouponSchema)
  create(@CurrentUser() user: SessionUser, @Param("courseId", uuid) courseId: string, @Body() input: unknown) {
    return this.commerce.createCoupon(courseId, user.id, validated(CreateCouponSchema, input));
  }
}

@ApiTags("Checkout")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@RequireRoles("STUDENT", "INSTRUCTOR")
@Controller("cart")
export class CartController {
  constructor(@Inject(CommerceService) private readonly commerce: CommerceService) {}

  @Post("coupon")
  @HttpCode(200)
  @openApiBody(CheckoutQuoteSchema)
  quote(@Body() input: unknown) { return this.commerce.quote(validated(CheckoutQuoteSchema, input)); }
}

@ApiTags("Pedidos")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@RequireRoles("STUDENT", "INSTRUCTOR")
@Controller("orders")
export class OrderController {
  constructor(@Inject(CommerceService) private readonly commerce: CommerceService) {}

  @Get()
  list(@CurrentUser() user: SessionUser) { return this.commerce.list(user.id); }

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  @ApiHeader({ name: "Idempotency-Key", required: true, description: "UUID criado uma vez por tentativa de compra" })
  @openApiBody(CreateOrderSchema)
  create(@CurrentUser() user: SessionUser, @Headers("idempotency-key") key: unknown, @Body() input: unknown) {
    return this.commerce.start(user.id, validated(z.uuid(), key), validated(CreateOrderSchema, input));
  }

  @Get(":id")
  detail(@CurrentUser() user: SessionUser, @Param("id", uuid) id: string) { return this.commerce.detail(user.id, id); }

  @Post(":id/payment")
  @HttpCode(200)
  resume(@CurrentUser() user: SessionUser, @Param("id", uuid) id: string) { return this.commerce.resume(user.id, id); }

  @Post(":id/cancel")
  @HttpCode(200)
  cancel(@CurrentUser() user: SessionUser, @Param("id", uuid) id: string) { return this.commerce.cancel(user.id, id); }
}

@ApiTags("Integração Stripe")
@Controller("webhooks")
export class StripeWebhookController {
  constructor(@Inject(PaymentQueue) private readonly queue: PaymentQueue) {}

  @Post("stripe")
  @HttpCode(200)
  @SkipThrottle()
  @ApiHeader({ name: "Stripe-Signature", required: true })
  receive(@Req() request: RawBodyRequest<Request>, @Headers("stripe-signature") signature?: string) {
    if (!request.rawBody || !signature) throw new CommerceError("INVALID_WEBHOOK", "Assinatura Stripe obrigatória.");
    return this.queue.accept(request.rawBody, signature);
  }
}
