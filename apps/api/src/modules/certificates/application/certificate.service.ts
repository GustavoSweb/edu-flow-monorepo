import { Inject, Injectable, Logger } from "@nestjs/common";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { CertificateDto, MyCertificateDto } from "@eduflow/contracts";
import { API_CONFIG, type ApiConfig } from "../../../config";
import { PrismaService } from "../../../prisma";
import { storageClient } from "../../../storage";
import { certificateIssued } from "../../notifications";
import { CertificateNotFound, type CertificateSnapshot } from "../domain/certificate";
import { renderCertificate } from "../infrastructure/certificate-pdf";

function documentView(record: CertificateSnapshot & { code: string; issuedAt: Date }): CertificateDto {
  const { code, course, student, instructor, hours, modules, completedAt, issuedAt } = record;
  return { code, course, student, instructor, hours, modules, completedAt: completedAt.toISOString(), issuedAt: issuedAt.toISOString() };
}

@Injectable()
export class CertificateService {
  private readonly storage: ReturnType<typeof storageClient>;
  private readonly logger = new Logger(CertificateService.name);

  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) { this.storage = storageClient(config); }

  async list(userId: string): Promise<MyCertificateDto[]> {
    const where = { enrollment: { userId }, revokedAt: null } as const;
    const load = () => this.db.certificate.findMany({
      where, orderBy: [{ completedAt: "desc" }, { id: "desc" }],
      include: { enrollment: { select: { course: { select: { slug: true } } } } },
    });
    let records = await load();
    if (!this.config.REDIS_URL) {
      const pending = records.filter((record) => !record.issuedAt).slice(0, 20);
      if (pending.length) {
        await Promise.allSettled(pending.map((record) => this.issue(record.enrollmentId)));
        records = await load();
      }
    }
    return records.map((record) => {
      const slug = record.enrollment.course.slug;
      return record.issuedAt
        ? { status: "ISSUED", certificate: documentView({ ...record, issuedAt: record.issuedAt }), slug, enrollmentId: record.enrollmentId }
        : { status: "PENDING", course: record.course, slug, enrollmentId: record.enrollmentId };
    });
  }

  async verification(code: string): Promise<CertificateDto> {
    const certificate = await this.db.certificate.findFirst({ where: { code, revokedAt: null, issuedAt: { not: null } } });
    if (!certificate?.issuedAt) throw new CertificateNotFound();
    return documentView({ ...certificate, issuedAt: certificate.issuedAt });
  }

  async download(userId: string, code: string) {
    const certificate = await this.db.certificate.findFirst({
      where: { code, revokedAt: null, issuedAt: { not: null }, enrollment: { userId } },
    });
    if (!certificate) throw new CertificateNotFound();
    return getSignedUrl(this.storage, new GetObjectCommand({
      Bucket: this.config.S3_BUCKET, Key: certificate.pdfKey,
      ResponseContentType: "application/pdf", ResponseCacheControl: "private, no-store",
      ResponseContentDisposition: `attachment; filename="eduflow-${certificate.code}.pdf"`,
    }), { expiresIn: 60 });
  }

  async issue(enrollmentId: string) {
    const certificate = await this.db.certificate.findUnique({
      where: { enrollmentId }, include: { enrollment: { select: { userId: true } } },
    });
    if (!certificate || certificate.issuedAt || certificate.revokedAt) return;
    const url = new URL(`/certificado/${certificate.code}`, this.config.WEB_ORIGIN).href;
    const body = await renderCertificate(certificate, url);
    await this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM certificates WHERE id = ${certificate.id}::uuid FOR UPDATE`;
      const pending = await db.certificate.findFirst({ where: { id: certificate.id, issuedAt: null, revokedAt: null }, select: { id: true } });
      if (!pending) return;
      await this.storage.send(new PutObjectCommand({
        Bucket: this.config.S3_BUCKET, Key: certificate.pdfKey, Body: body,
        ContentType: "application/pdf", CacheControl: "private, no-store",
      }), { abortSignal: AbortSignal.timeout(15_000) });
      const updated = await db.certificate.updateMany({
        where: { enrollmentId, issuedAt: null, revokedAt: null }, data: { issuedAt: new Date() },
      });
      if (updated.count) await certificateIssued(db, certificate, certificate.enrollment.userId);
    }, { timeout: 20_000 });
  }

  async recoverPending() {
    const pending = await this.db.certificate.findMany({
      where: { issuedAt: null, revokedAt: null }, select: { enrollmentId: true },
      orderBy: { completedAt: "asc" }, take: 100,
    });
    for (const { enrollmentId } of pending) {
      try { await this.issue(enrollmentId); }
      catch { this.logger.warn(`Não foi possível emitir o certificado da matrícula ${enrollmentId}.`); }
    }
  }
}
