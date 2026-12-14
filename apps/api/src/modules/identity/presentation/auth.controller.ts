import {
  Body, Controller, Get, HttpCode, Inject, Post, Query, Req, Res,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { CookieOptions, Request, Response } from "express";
import { LoginSchema, RegisterSchema, type SessionUser } from "@eduflow/contracts";
import { z } from "zod";
import { API_CONFIG, type ApiConfig } from "../../../config";
import { openApiBody, validated } from "../../../http-validation";
import { IdentityService } from "../application/identity.service";
import { IdentityError } from "../domain/identity";
import { GoogleOAuth, googleCookie, googleDeletionCookie, googleStartSchema, type GoogleIntent } from "../infrastructure/google-oauth";
import { readCookie, SessionAuth } from "./session-auth";

const ACCESS_COOKIE = "ef_session";
const REFRESH_COOKIE = "ef_refresh";
const ACCESS_SECONDS = 15 * 60;
const verifyEmailSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

@ApiTags("Identidade")
@Controller("auth")
export class AuthController {
  readonly #cookie: CookieOptions;

  constructor(
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(SessionAuth) private readonly session: SessionAuth,
    @Inject(GoogleOAuth) private readonly google: GoogleOAuth,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {
    this.#cookie = { httpOnly: true, secure: config.NODE_ENV === "production", sameSite: "lax", path: "/" };
  }

  @Get("google/status")
  googleStatus() {
    return { enabled: this.google.enabled };
  }

  @Post("google/start")
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  async startGoogle(@Body() input: unknown, @Req() request: Request, @Res() response: Response) {
    const parsed = googleStartSchema.safeParse(input);
    const intent = parsed.data?.intent ?? "login";
    response.setHeader("Cache-Control", "no-store");
    if (!this.google.enabled) return this.googleResult(response, intent, "unavailable");
    if (request.headers.origin !== this.config.WEB_ORIGIN || !parsed.success) {
      return this.googleResult(response, intent, "failed");
    }
    const { next, acceptTerms } = parsed.data;
    if ((intent === "signup" || intent === "delete") && acceptTerms !== "on") return this.googleResult(response, intent, "terms");
    try {
      const owner = intent === "link" || intent === "delete" ? await this.session.claims(request) : undefined;
      if (owner === null) return this.googleResult(response, intent, "failed");
      const { cookie, url } = await this.google.start(intent, next, owner);
      response.cookie(googleCookie, cookie, { ...this.#cookie, path: "/api/auth/google", maxAge: 600_000 });
      response.redirect(303, url);
    } catch {
      this.googleResult(response, intent, "failed");
    }
  }

  @Get("google/callback")
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  async finishGoogle(@Query("state") state: unknown, @Query("code") code: unknown, @Req() request: Request, @Res() response: Response) {
    response.setHeader("Cache-Control", "no-store");
    const flow = await this.google.flow(readCookie(request, googleCookie), state);
    if (!flow) return this.googleResult(response, "login", "failed");
    response.clearCookie(googleCookie, { ...this.#cookie, path: "/api/auth/google" });
    if (typeof code !== "string" || !code || code.length > 2048) {
      return this.googleResult(response, flow.intent, "cancelled");
    }

    try {
      const profile = await this.google.profile(code, flow);
      if (flow.intent === "delete") {
        const claims = await this.session.claims(request);
        if (!claims || claims.sub !== flow.userId || claims.sid !== flow.sessionId || !await this.identity.ownsGoogleIdentity(claims.sub, profile.subject)) {
          return this.googleResult(response, flow.intent, "deletion_failed");
        }
        const proof = await this.google.deletionProof(claims.sub, claims.sid, profile.subject);
        response.cookie(googleDeletionCookie, proof, { ...this.#cookie, path: "/api/me", maxAge: 300_000 });
        return this.googleResult(response, flow.intent, "deletion_verified");
      }
      if (flow.intent === "link") {
        const user = await this.session.user(request);
        if (user.id !== flow.userId || !await this.identity.linkGoogle(user.id, profile)) {
          return this.googleResult(response, flow.intent, "link_failed");
        }
        return this.googleResult(response, flow.intent, "linked");
      }
      const user = await this.setSession(response, await this.identity.loginWithGoogle(profile, flow.intent === "signup"));
      const home = user.role === "ADMIN" ? "/admin" : user.role === "INSTRUCTOR" ? "/instrutor" : "/cursos";
      return response.redirect(303, new URL(this.google.safeNext(flow.next) ?? home, this.config.WEB_ORIGIN).href);
    } catch (error) {
      const result = error instanceof IdentityError
        ? error.code === "EMAIL_TAKEN" ? "existing" : error.code === "ACCOUNT_BLOCKED" ? "blocked" : "signup_required"
        : flow.intent === "link" ? "link_failed" : "failed";
      return this.googleResult(response, flow.intent, result);
    }
  }

  private googleResult(response: Response, intent: GoogleIntent, result: string) {
    const path = (intent === "link" || intent === "delete") ? "/minha-conta/privacidade" : intent === "signup" ? "/cadastro" : "/entrar";
    const url = new URL(path, this.config.WEB_ORIGIN);
    url.searchParams.set("google", result);
    return response.redirect(303, url.href);
  }

  @Post("register")
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @openApiBody(RegisterSchema)
  register(@Body() input: unknown) {
    return this.identity.register(validated(RegisterSchema, input));
  }

  @Post("verify-email")
  @HttpCode(200)
  @openApiBody(verifyEmailSchema)
  verifyEmail(@Body() input: unknown) {
    return this.identity.verifyEmail(validated(verifyEmailSchema, input).token);
  }

  @Post("login")
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @openApiBody(LoginSchema)
  async login(@Body() input: unknown, @Res({ passthrough: true }) response: Response) {
    return this.setSession(response, await this.identity.login(validated(LoginSchema, input)));
  }

  @Post("refresh")
  @HttpCode(200)
  @ApiCookieAuth(REFRESH_COOKIE)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.setSession(response, await this.identity.refresh(readCookie(request, REFRESH_COOKIE)));
  }

  @Get("me")
  @ApiCookieAuth(ACCESS_COOKIE)
  async me(@Req() request: Request) {
    return this.session.user(request);
  }

  @Post("logout")
  @HttpCode(200)
  @ApiCookieAuth(ACCESS_COOKIE)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.identity.logout((await this.session.claims(request))?.sid, readCookie(request, REFRESH_COOKIE));
    response.clearCookie(ACCESS_COOKIE, this.#cookie);
    response.clearCookie(REFRESH_COOKIE, this.#cookie);
    return { signedOut: true };
  }

  private async setSession(response: Response, session: {
    user: SessionUser; id: string; refresh: string; expiresAt: Date; remember: boolean;
  }) {
    const access = await this.jwt.signAsync({ sid: session.id, role: session.user.role }, {
      subject: session.user.id,
      expiresIn: ACCESS_SECONDS,
      algorithm: "HS256",
      issuer: "eduflow-api",
      audience: "eduflow-web",
    });
    response.cookie(ACCESS_COOKIE, access, { ...this.#cookie, ...(session.remember && { maxAge: ACCESS_SECONDS * 1000 }) });
    response.cookie(REFRESH_COOKIE, session.refresh, { ...this.#cookie, ...(session.remember && { expires: session.expiresAt }) });
    return session.user;
  }
}
