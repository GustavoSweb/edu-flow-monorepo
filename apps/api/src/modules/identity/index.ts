import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { API_CONFIG, type ApiConfig } from "../../config";
import { PrismaService } from "../../prisma";
import { IdentityService } from "./application/identity.service";
import { IdentityRepository, PasswordHasher, VerificationMailer } from "./domain/identity";
import { ArgonPasswordHasher, SmtpVerificationMailer } from "./infrastructure/identity-adapters";
import { PrismaIdentityRepository } from "./infrastructure/prisma-identity.repository";
import { GoogleOAuth } from "./infrastructure/google-oauth";
import { AuthController } from "./presentation/auth.controller";
import { SessionAuth, SessionGuard } from "./presentation/session-auth";

export { CurrentUser, RequireRoles, SessionGuard } from "./presentation/session-auth";
export { readCookie, SessionAuth } from "./presentation/session-auth";
export { GoogleOAuth, googleDeletionCookie } from "./infrastructure/google-oauth";
export { PasswordHasher } from "./domain/identity";

@Module({
  imports: [JwtModule.registerAsync({
    inject: [API_CONFIG],
    useFactory: (config: ApiConfig) => ({ secret: config.JWT_SECRET }),
  })],
  controllers: [AuthController],
  providers: [
    IdentityService,
    GoogleOAuth,
    SessionAuth,
    SessionGuard,
    PrismaService,
    { provide: IdentityRepository, useClass: PrismaIdentityRepository },
    { provide: PasswordHasher, useClass: ArgonPasswordHasher },
    { provide: VerificationMailer, useClass: SmtpVerificationMailer },
  ],
  exports: [SessionAuth, SessionGuard, PrismaService, PasswordHasher, GoogleOAuth],
})
export class IdentityModule {}
