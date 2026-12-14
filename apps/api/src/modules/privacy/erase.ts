import { randomUUID } from "node:crypto";
import { DeleteObjectCommand, ListObjectVersionsCommand } from "@aws-sdk/client-s3";
import { ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { API_CONFIG, type ApiConfig } from "../../config";
import { PrismaService } from "../../prisma";
import { storageClient } from "../../storage";
import { PasswordHasher } from "../identity";
import { BACKUP_RETENTION_MS } from "./retention";

@Injectable()
export class AccountErasure implements OnModuleInit, OnModuleDestroy {
  private readonly client;
  private readonly logger = new Logger(AccountErasure.name);
  private timer?: ReturnType<typeof setInterval>;
  private current?: Promise<void>;

  constructor(@Inject(PrismaService) private readonly db: PrismaService, @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(PasswordHasher) private readonly passwords: PasswordHasher) {
    this.client = storageClient(config);
  }

  async approve(id: string, reviewerId: string, successorId?: string) {
    const initial = await this.db.privacyRequest.findUnique({ where: { id } });
    if (!initial) throw new NotFoundException("Solicitação não encontrada.");
    if (initial.status === "COMPLETED" && !initial.userId) return initial;
    if (!initial.userId) throw new ConflictException("A solicitação não está vinculada a uma conta ativa.");
    const userId = initial.userId;
    if (userId === reviewerId) throw new ForbiddenException("A aprovação deve ser feita por outro administrador.");
    if (successorId === userId) throw new ConflictException("Escolha outro instrutor para os cursos.");
    const passwordHash = await this.passwords.hash(randomUUID());

    return this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM users WHERE id IN (${userId}::uuid, ${reviewerId}::uuid, ${successorId ?? null}::uuid) ORDER BY id FOR UPDATE`;
      const actor = await db.user.findUnique({ where: { id: reviewerId, blockedAt: null }, select: { role: true } });
      if (actor?.role !== "ADMIN") throw new ForbiddenException("Acesso administrativo necessário.");
      await db.$queryRaw`SELECT id FROM privacy_requests WHERE id = ${id}::uuid FOR UPDATE`;
      const request = await db.privacyRequest.findUniqueOrThrow({ where: { id } });
      if (request.status === "ERASING" || request.status === "COMPLETED") return request;
      if (request.status !== "IN_REVIEW") throw new ConflictException("Inicie a análise antes de aprovar a exclusão.");

      const user = await db.user.findUniqueOrThrow({
        where: { id: userId }, select: { email: true, connectAccountId: true, erasedAt: true },
      });
      if (user.erasedAt) throw new ConflictException("Esta conta já foi excluída.");
      if (await db.courseSubscription.findFirst({ where: { buyerId: userId, openKey: { not: null } }, select: { id: true } })) {
        throw new ConflictException("Encerre as assinaturas e sessões de pagamento antes de aprovar a exclusão.");
      }
      await db.$queryRaw`SELECT id FROM courses WHERE owner_id = ${userId}::uuid ORDER BY id FOR UPDATE`;
      const courses = await db.course.count({ where: { ownerId: userId } });
      if (courses && (!successorId || !await db.user.findFirst({
        where: { id: successorId, role: "INSTRUCTOR", blockedAt: null, erasedAt: null }, select: { id: true },
      }))) throw new ConflictException("Indique um instrutor ativo para assumir os cursos e preservar o acesso dos alunos.");

      if (await db.order.findFirst({ where: { status: { in: ["PENDING", "REFUND_REQUESTED"] },
        OR: [{ buyerId: userId }, { instructorId: userId }, { course: { ownerId: userId } }] }, select: { id: true } })
        || await db.payout.findFirst({ where: { instructorId: userId, status: { in: ["SCHEDULED", "PROCESSING", "REVERSAL_PENDING"] } },
          select: { id: true } })) throw new ConflictException("Concilie os pedidos, estornos e repasses em aberto antes de aprovar.");

      const now = new Date();
      const stripeOrders = await db.order.findMany({
        where: { buyerId: userId, stripeIntentId: { not: null } }, select: { stripeIntentId: true },
      });
      const subscriptions = await db.courseSubscription.findMany({ where: { buyerId: userId }, select: { stripeId: true, stripeSessionId: true } });
      const stripeReferences = [user.connectAccountId, ...stripeOrders.map(({ stripeIntentId }) => stripeIntentId),
        ...subscriptions.flatMap(({ stripeId, stripeSessionId }) => [stripeId, stripeSessionId])]
        .filter((ref): ref is string => ref !== null);
      await db.privacyRetentionTask.createMany({ data: [
        { requestId: id, target: "BACKUP", dueAt: new Date(now.getTime() + BACKUP_RETENTION_MS) },
        { requestId: id, target: "SMTP", dueAt: now, references: [user.email] },
        ...(stripeReferences.length
          ? [{ requestId: id, target: "STRIPE" as const, dueAt: now, references: stripeReferences }]
          : []),
      ] });
      // Enrollment locks serialize against progress and certificate registration.
      await db.$queryRaw`SELECT id FROM enrollments WHERE user_id = ${userId}::uuid ORDER BY id FOR UPDATE`;
      const enrollment = { userId };
      const certificates = await db.certificate.findMany({ where: { enrollment }, select: { pdfKey: true } });
      await db.certificate.deleteMany({ where: { enrollment } });
      await db.lessonProgress.deleteMany({ where: { enrollment } });
      await db.enrollment.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
      await db.assessmentAttempt.deleteMany({ where: { userId } });
      await db.answer.deleteMany({ where: { studentId: userId } });
      await db.codeSubmission.deleteMany({ where: { studentId: userId } });
      await db.instructorApplication.deleteMany({ where: { applicantId: userId } });
      await db.notification.deleteMany({ where: { userId } });
      await db.session.deleteMany({ where: { userId } });
      await db.refund.updateMany({ where: { order: { buyerId: userId } }, data: { details: null, note: null } });
      if (courses && successorId) await db.course.updateMany({ where: { ownerId: userId }, data: { ownerId: successorId, revision: { increment: 1 } } });
      await db.privacyRequest.updateMany({ where: { userId, id: { not: id } }, data: { note: null, userId: null } });
      await db.user.update({ where: { id: userId }, data: {
        name: "Conta excluída", email: `deleted-${randomUUID()}@example.invalid`, passwordHash,
        role: "STUDENT", blockedAt: now, erasedAt: now, emailVerifiedAt: null, connectAccountId: null, googleSubject: null,
        verificationTokenHash: null, verificationExpiresAt: null,
      } });
      return db.privacyRequest.update({ where: { id }, data: {
        status: "ERASING", reviewerId, note: null, storageKeys: certificates.map(({ pdfKey }) => pdfKey),
        // Previously issued upload forms expire after 15 minutes.
        nextErasureAt: new Date(now.getTime() + 16 * 60_000),
      } });
    }, { timeout: 30_000 });
  }

  onModuleInit() {
    this.timer = setInterval(() => {
      this.current ??= this.cleanNext().catch(() => this.logger.warn("A limpeza dos arquivos de privacidade será retomada."))
        .finally(() => { this.current = undefined; });
    }, this.config.NODE_ENV === "test" ? 350 : 5000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.current;
    this.client.destroy();
  }

  private async cleanNext() {
    await this.db.$transaction(async (db) => {
      const [entry] = await db.$queryRaw<{ id: string }[]>`
        SELECT id FROM privacy_requests WHERE status = 'ERASING' AND next_erasure_at <= NOW()
        ORDER BY next_erasure_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
      `;
      if (!entry) return;
      const row = await db.privacyRequest.findUniqueOrThrow({ where: { id: entry.id } });
      if (!row.userId) throw new Error("Limpeza pendente sem referência da conta.");
      const scope = [
        ...row.storageKeys.map((key) => ({ key, exact: true })),
        { key: `instructor-samples/pending/${row.userId}/`, exact: false },
        { key: `instructor-samples/submitted/${row.userId}/`, exact: false },
      ];
      const signal = AbortSignal.timeout(30_000);
      try {
        for (const { key, exact } of scope) {
          // Collect a page before deleting, then restart listing to avoid pagination skips.
          while (true) {
            const page = await this.client.send(new ListObjectVersionsCommand({
              Bucket: this.config.S3_BUCKET, Prefix: key,
            }), { abortSignal: signal });
            const versions = [...(page.Versions ?? []), ...(page.DeleteMarkers ?? [])]
              .filter((version) => version.Key && (!exact || version.Key === key));
            for (const version of versions) {
              await this.client.send(new DeleteObjectCommand({
                Bucket: this.config.S3_BUCKET, Key: version.Key, VersionId: version.VersionId,
              }), { abortSignal: signal });
            }
            if (!versions.length || !page.IsTruncated) break;
          }
        }
      } catch {
        await db.privacyRequest.update({ where: { id: row.id }, data: { nextErasureAt: new Date(Date.now() + 60_000) } });
        this.logger.warn(`Limpeza pendente para o protocolo ${row.id}.`);
        return;
      }
      await db.privacyRequest.update({ where: { id: row.id }, data: {
        status: "COMPLETED", storageKeys: [], nextErasureAt: null, userId: null,
      } });
    }, { timeout: 35_000 });
  }

}
