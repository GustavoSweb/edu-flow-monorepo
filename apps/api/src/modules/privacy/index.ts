import { Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, Inject, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Query, Req, Res, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { DeletionRequestSchema, PrivacyDecisionSchema, PrivacyRetentionDecisionSchema, PrivacyStateSchema, type PrivacyRequestDto, type SessionUser } from "@eduflow/contracts";
import type { Request, Response } from "express";
import type { PrivacyRequest } from "../../generated/prisma/client";
import { openApiBody, validated } from "../../http-validation";
import { PrismaService } from "../../prisma";
import { CurrentUser, GoogleOAuth, googleDeletionCookie, IdentityModule, PasswordHasher, readCookie, RequireRoles, SessionAuth, SessionGuard } from "../identity";
import { personalData } from "./export";
import { AccountErasure } from "./erase";

function view(row: PrivacyRequest): PrivacyRequestDto {
  const { id, status, requestedAt, updatedAt, note } = row;
  return { id, status, requestedAt: requestedAt.toISOString(), updatedAt: updatedAt.toISOString(), note };
}

@ApiTags("Privacidade")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@Controller()
class PrivacyController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService, @Inject(PasswordHasher) private readonly passwords: PasswordHasher,
    @Inject(AccountErasure) private readonly erasure: AccountErasure,
    @Inject(GoogleOAuth) private readonly google: GoogleOAuth, @Inject(SessionAuth) private readonly session: SessionAuth) {}

  @Get("me")
  profile(@CurrentUser() user: SessionUser) { return user; }

  @Get("me/data-export")
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async export(@CurrentUser() user: SessionUser, @Res() response: Response) {
    const data = await this.db.$transaction((db) => personalData(db, user.id), { isolationLevel: "RepeatableRead", timeout: 20_000 });
    response.set({
      "Content-Disposition": 'attachment; filename="eduflow-dados-pessoais.json"',
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    }).json({ version: 1, exportedAt: new Date().toISOString(), data });
  }

  @Get("me/deletion-request")
  async latest(@CurrentUser() user: SessionUser) {
    const row = await this.db.privacyRequest.findFirst({ where: { userId: user.id }, orderBy: [{ requestedAt: "desc" }, { id: "desc" }] });
    return row ? view(row) : null;
  }

  @Delete("me")
  @HttpCode(202)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @openApiBody(DeletionRequestSchema)
  async request(@CurrentUser() user: SessionUser, @Body() input: unknown, @Req() request: Request) {
    const confirmation = validated(DeletionRequestSchema, input);
    const account = await this.db.user.findUnique({ where: { id: user.id, blockedAt: null }, select: { passwordHash: true } });
    if (!account) throw new ForbiddenException("Confirme sua conta e tente novamente.");
    const proof = "google" in confirmation ? await this.google.deletionSubject(
      readCookie(request, googleDeletionCookie), user.id, (await this.session.claims(request))?.sid,
    ) : null;
    if ("google" in confirmation ? !proof : !await this.passwords.verify(account.passwordHash, confirmation.password)) {
      throw new ForbiddenException("Confirme sua identidade e tente novamente.");
    }
    return this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`;
      if (!await db.user.findUnique({ where: { id: user.id, blockedAt: null, ...(proof ? { googleSubject: proof } : { passwordHash: account.passwordHash }) }, select: { id: true } })) {
        throw new ForbiddenException("Confirme sua conta e tente novamente.");
      }
      const existing = await db.privacyRequest.findFirst({ where: { userId: user.id, status: { in: ["REQUESTED", "IN_REVIEW"] } } });
      return view(existing ?? await db.privacyRequest.create({ data: { userId: user.id } }));
    });
  }

  @Patch("me/deletion-request/:id/cancel")
  async cancel(@CurrentUser() user: SessionUser, @Param("id", ParseUUIDPipe) id: string) {
    const [row] = await this.db.privacyRequest.updateManyAndReturn({
      where: { id, userId: user.id, status: "REQUESTED" }, data: { status: "CANCELED" },
    });
    if (row) return view(row);
    const existing = await this.db.privacyRequest.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new NotFoundException("Solicitação não encontrada.");
    if (existing.status === "CANCELED") return view(existing);
    throw new ConflictException("A solicitação já foi encaminhada para análise.");
  }

  @Get("admin/privacy")
  @RequireRoles("ADMIN")
  async reviewList(@Query("status") filter: unknown) {
    const status = validated(PrivacyStateSchema.optional(), filter) ?? "REQUESTED";
    const rows = await this.db.privacyRequest.findMany({ where: { status }, take: 100,
      orderBy: [{ requestedAt: "asc" }, { id: "asc" }], include: { user: { select: { id: true, email: true, name: true } } } });
    return rows.map((row) => ({ ...view(row), account: row.user }));
  }

  @Patch("admin/privacy/:id")
  @RequireRoles("ADMIN")
  @openApiBody(PrivacyDecisionSchema)
  async review(@CurrentUser() user: SessionUser, @Param("id", ParseUUIDPipe) id: string, @Body() input: unknown) {
    const decision = validated(PrivacyDecisionSchema, input);
    if (decision.action === "APPROVE") return view(await this.erasure.approve(id, user.id, decision.successorId));
    const [row] = await this.db.privacyRequest.updateManyAndReturn({
      where: { id, status: decision.action === "REVIEW" ? "REQUESTED" : "IN_REVIEW" },
      data: { reviewerId: user.id, status: decision.action === "REVIEW" ? "IN_REVIEW" : "DENIED",
        note: decision.action === "REVIEW" ? null : decision.note },
    });
    if (row) return view(row);
    if (!await this.db.privacyRequest.findUnique({ where: { id }, select: { id: true } })) throw new NotFoundException("Solicitação não encontrada.");
    throw new ConflictException("A situação da solicitação mudou.");
  }

  @Get("admin/privacy/successors")
  @RequireRoles("ADMIN")
  successors() {
    return this.db.user.findMany({ where: { role: "INSTRUCTOR", blockedAt: null, erasedAt: null },
      select: { id: true, name: true, email: true }, orderBy: [{ name: "asc" }, { id: "asc" }] });
  }

  @Get("admin/privacy/retention")
  @RequireRoles("ADMIN")
  async retention(@Res({ passthrough: true }) response: Response) {
    response.set("Cache-Control", "private, no-store");
    return this.db.privacyRetentionTask.findMany({
      where: { OR: [{ outcome: null }, { outcome: "REQUIRED_RETENTION" }] },
      orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: 100,
    });
  }

  @Patch("admin/privacy/retention/:id")
  @RequireRoles("ADMIN")
  @openApiBody(PrivacyRetentionDecisionSchema)
  async recordRetention(@CurrentUser() user: SessionUser, @Param("id", ParseUUIDPipe) id: string, @Body() input: unknown) {
    const decision = validated(PrivacyRetentionDecisionSchema, input);
    const now = new Date();
    const reviewAt = decision.outcome === "REQUIRED_RETENTION" ? new Date(decision.reviewAt) : null;
    if (reviewAt && reviewAt <= now) throw new ConflictException("Informe uma data futura para revisar a conservação.");
    const [task] = await this.db.privacyRetentionTask.updateManyAndReturn({
      where: {
        id, dueAt: { lte: now },
        OR: [{ outcome: null }, { outcome: "REQUIRED_RETENTION" }],
      },
      data: {
        outcome: decision.outcome, evidence: decision.evidence, reviewedAt: now, reviewedBy: user.id,
        ...(reviewAt ? { dueAt: reviewAt } : { references: [] }),
      },
    });
    if (!task) throw new ConflictException("A verificação ainda não venceu ou já foi concluída.");
    return task;
  }
}

@Module({ imports: [IdentityModule], controllers: [PrivacyController], providers: [AccountErasure] })
export class PrivacyModule {}
