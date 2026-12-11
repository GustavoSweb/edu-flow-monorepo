import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { API_CONFIG, type ApiConfig } from "../../../config";
import { CertificateService } from "../application/certificate.service";

type Job = { enrollmentId: string } | { recover: true };
const name = "eduflow-certificates";

@Injectable()
export class CertificateQueue implements OnModuleInit, OnModuleDestroy {
  private queue?: Queue<Job, void, string>;
  private worker?: Worker<Job, void, string>;
  private producer?: Redis;
  private consumer?: Redis;
  private nextWarning = 0;
  private readonly logger = new Logger(CertificateQueue.name);

  constructor(
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(CertificateService) private readonly certificates: CertificateService,
  ) {}

  async onModuleInit() {
    const url = this.config.REDIS_URL;
    if (!url) return;
    this.producer = new Redis(url, { maxRetriesPerRequest: 1, connectTimeout: 5000 });
    this.producer.on("error", () => this.warn());
    this.queue = new Queue<Job, void, string>(name, { connection: this.producer });
    this.queue.on("error", () => this.warn());
    await this.queue.upsertJobScheduler("recover-certificates", { every: 60_000 }, {
      name: "recover", data: { recover: true }, opts: { removeOnComplete: true, removeOnFail: 100 },
    });
    this.consumer = new Redis(url, { maxRetriesPerRequest: null });
    this.consumer.on("error", () => this.warn());
    this.worker = new Worker<Job, void, string>(name, async ({ data }) => {
      if ("enrollmentId" in data) return this.certificates.issue(data.enrollmentId);
      return this.certificates.recoverPending();
    }, { connection: this.consumer, concurrency: 2 });
    this.worker.on("error", () => this.warn());
    this.worker.on("failed", (job) => this.logger.warn(`Falha na emissão do certificado no job ${job?.id ?? "desconhecido"}.`));
  }

  async dispatch(enrollmentId: string) {
    try {
      if (this.queue) {
        await this.queue.add("issue", { enrollmentId }, {
          jobId: enrollmentId, attempts: 5, backoff: { type: "exponential", delay: 1000 },
          removeOnComplete: true, removeOnFail: true,
        });
      } else {
        await this.certificates.issue(enrollmentId);
      }
    } catch {
      this.warn();
    }
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    this.consumer?.disconnect();
    this.producer?.disconnect();
  }

  private warn() {
    const now = Date.now();
    if (now < this.nextWarning) return;
    this.nextWarning = now + 30_000;
    this.logger.warn("A emissão de certificados está temporariamente indisponível.");
  }
}
