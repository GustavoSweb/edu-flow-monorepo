import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { API_CONFIG, type ApiConfig } from "../../../config";

const randomToken = () => randomBytes(32).toString("base64url");
const tokenSchema = z.string().regex(/^[\w-]{43}$/);
const intentSchema = z.enum(["login", "signup", "link", "delete"]);
const flowSchema = z.object({
  state: tokenSchema, nonce: tokenSchema, verifier: tokenSchema,
  intent: intentSchema, next: z.string().max(2048).optional(), userId: z.uuid().optional(), sessionId: z.uuid().optional(),
});
export const googleStartSchema = z.object({
  intent: intentSchema,
  next: z.string().max(2048).optional(),
  acceptTerms: z.literal("on").optional(),
});
export type GoogleIntent = z.infer<typeof intentSchema>;
const claimsSchema = z.object({
  sub: z.string().min(1).max(255), email: z.email().max(254),
  email_verified: z.literal(true), nonce: tokenSchema, name: z.string().trim().optional(),
});
const cookieToken = { issuer: "eduflow-api", audience: "eduflow-google-oauth" };
export const googleCookie = "ef_google_oauth";
export const googleDeletionCookie = "ef_google_deletion";
const deletionToken = { issuer: "eduflow-api", audience: "eduflow-google-deletion" };

@Injectable()
export class GoogleOAuth {
  private readonly client?: OAuth2Client;

  constructor(
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {
    if (config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET) {
      const callback = new URL("/api/auth/google/callback", config.WEB_ORIGIN).href;
      this.client = new OAuth2Client({ clientId: config.GOOGLE_CLIENT_ID, clientSecret: config.GOOGLE_CLIENT_SECRET, redirectUri: callback });
    }
  }

  get enabled() { return Boolean(this.client); }

  safeNext(value?: string) {
    if (!value?.startsWith("/") || value.startsWith("//")) return undefined;
    const target = URL.parse(value, this.config.WEB_ORIGIN);
    if (target?.origin !== this.config.WEB_ORIGIN || target.pathname.startsWith("/api/")) return undefined;
    return target.pathname + target.search + target.hash;
  }

  async start(intent: GoogleIntent, next?: string, session?: { sub: string; sid: string }) {
    if (!this.client) throw new Error("Google OAuth indisponível.");
    const flow = { state: randomToken(), nonce: randomToken(), verifier: randomToken(), intent, next: this.safeNext(next), userId: session?.sub, sessionId: session?.sid };
    const cookie = await this.jwt.signAsync(flow, { ...cookieToken, expiresIn: 600, algorithm: "HS256" });
    const url = new URL(this.client.generateAuthUrl({
      scope: ["openid", "email", "profile"], state: flow.state,
      code_challenge_method: CodeChallengeMethod.S256,
      code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"),
    }));
    url.searchParams.set("nonce", flow.nonce);
    if (intent === "delete") url.searchParams.set("prompt", "select_account");
    return { url: url.href, cookie };
  }

  async flow(cookie: string | undefined, state: unknown) {
    if (!cookie) return null;
    try {
      const parsed = flowSchema.parse(await this.jwt.verifyAsync(cookie, { ...cookieToken, algorithms: ["HS256"] }));
      const supplied = tokenSchema.parse(state);
      return timingSafeEqual(Buffer.from(supplied), Buffer.from(parsed.state)) ? parsed : null;
    } catch {
      return null;
    }
  }

  deletionProof(userId: string, sessionId: string, subject: string) {
    return this.jwt.signAsync({ userId, sessionId, subject }, { ...deletionToken, expiresIn: 300, algorithm: "HS256" });
  }

  async deletionSubject(proof: string | undefined, userId: string, sessionId: string | undefined) {
    if (!proof || !sessionId) return null;
    try {
      const result = z.object({ userId: z.uuid(), sessionId: z.uuid(), subject: z.string().min(1) })
        .parse(await this.jwt.verifyAsync(proof, { ...deletionToken, algorithms: ["HS256"] }));
      return result.userId === userId && result.sessionId === sessionId ? result.subject : null;
    } catch {
      return null;
    }
  }

  async profile(code: string, flow: z.infer<typeof flowSchema>) {
    if (!this.client) throw new Error("Google OAuth indisponível.");
    const exchange = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      body: new URLSearchParams({
        code, client_id: this.config.GOOGLE_CLIENT_ID!, client_secret: this.config.GOOGLE_CLIENT_SECRET!,
        redirect_uri: new URL("/api/auth/google/callback", this.config.WEB_ORIGIN).href,
        grant_type: "authorization_code", code_verifier: flow.verifier,
      }),
    });
    if (!exchange.ok) throw new Error("O Google recusou o código de autenticação.");
    const { id_token } = z.object({ id_token: z.string().min(1) }).parse(await exchange.json());
    const ticket = await this.client.verifyIdToken({ idToken: id_token, audience: this.config.GOOGLE_CLIENT_ID });
    const claims = claimsSchema.parse(ticket.getPayload());
    if (claims.nonce !== flow.nonce) throw new Error("Resposta do Google inválida.");
    return { subject: claims.sub, email: claims.email.toLowerCase(), name: Array.from(claims.name || claims.email.split("@")[0]!).slice(0, 120).join("") };
  }
}
