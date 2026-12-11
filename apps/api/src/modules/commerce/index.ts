import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity";
import { SettlementModule } from "../settlements";
import { CertificatesModule } from "../certificates";
import { CommerceService } from "./application/commerce.service";
import { SubscriptionsService } from "./application/subscriptions.service";
import { CommerceRepository, PaymentGateway } from "./domain/commerce";
import { PaymentQueue } from "./infrastructure/payment.queue";
import { PrismaCommerceRepository } from "./infrastructure/prisma-commerce.repository";
import { StripeGateway } from "./infrastructure/stripe.gateway";
import { CartController, CourseCouponController, OrderController, StripeWebhookController, SubscriptionController } from "./presentation/commerce.controller";

@Module({
  imports: [IdentityModule, SettlementModule, CertificatesModule],
  controllers: [CartController, CourseCouponController, OrderController, StripeWebhookController, SubscriptionController],
  providers: [
    CommerceService, PaymentQueue, SubscriptionsService,
    { provide: CommerceRepository, useClass: PrismaCommerceRepository },
    { provide: PaymentGateway, useClass: StripeGateway },
  ],
})
export class CommerceModule {}
