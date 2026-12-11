import "dotenv/config";
import "reflect-metadata";
import { Controller, Get, Global, Module } from "@nestjs/common";
import { APP_GUARD, NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import type { Request, Response, NextFunction } from "express";
import helmet from "helmet";
import { API_CONFIG, loadConfig } from "./config";
import { HttpErrorFilter, ResponseInterceptor } from "./http-response";
import { IdentityModule } from "./modules/identity";
import { InstructorOnboardingModule } from "./modules/instructor-onboarding";
import { CatalogModule } from "./modules/catalog";
import { CommerceModule } from "./modules/commerce";
import { LearningModule } from "./modules/learning";
import { AssessmentModule } from "./modules/assessment";
import { PracticeModule } from "./modules/practice";
import { MetricsModule } from "./modules/metrics";
import { NotificationsModule } from "./modules/notifications";
import { AdminModule } from "./modules/admin";
import { PrivacyModule } from "./modules/privacy";

@Global()
@Module({ providers: [{ provide: API_CONFIG, useFactory: loadConfig }], exports: [API_CONFIG] })
class ConfigModule {}

@Controller("health")
class HealthController {
  @Get()
  status() { return { status: "ok" }; }
}

@Module({
  imports: [ConfigModule, ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]), IdentityModule, InstructorOnboardingModule, CatalogModule, CommerceModule, LearningModule, AssessmentModule, PracticeModule, MetricsModule, NotificationsModule, AdminModule, PrivacyModule],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class AppModule {}

async function bootstrap() {
  const config = loadConfig();
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableShutdownHooks();
  app.setGlobalPrefix("api/v1");
  app.use(helmet({ referrerPolicy: { policy: "no-referrer" } }));
  app.enableCors({ origin: config.WEB_ORIGIN, credentials: true });
  app.use((request: Request, response: Response, next: NextFunction) => {
    const origin = request.headers.origin;
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && origin && origin !== config.WEB_ORIGIN) {
      response.status(403).json({ data: null, error: { code: "INVALID_ORIGIN" }, message: "Origem não autorizada." });
      return;
    }
    if (/^\/api\/v1\/(auth|me|admin|instructor|orders|subscriptions|cart|questions)(?:\/|$)/.test(request.path)) response.setHeader("Cache-Control", "no-store");
    next();
  });
  app.useGlobalFilters(new HttpErrorFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());
  const spec = new DocumentBuilder()
    .setTitle("EduFlow API")
    .setVersion("1")
    .addCookieAuth("ef_session", { type: "apiKey" }, "ef_session")
    .addCookieAuth("ef_refresh", { type: "apiKey" }, "ef_refresh")
    .build();
  SwaggerModule.setup("api/docs", app, () => SwaggerModule.createDocument(app, spec));
  await app.listen(config.PORT);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha ao iniciar a API.");
  process.exitCode = 1;
});
