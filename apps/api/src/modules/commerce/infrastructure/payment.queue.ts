import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { API_CONFIG, type ApiConfig } from "../../../config";
import { SettlementService } from "../../settlements";
import { CommerceService } from "../application/commerce.service";
import { SubscriptionsService } from "../application/subscriptions.service";
import { PaymentGateway, paymentUnavailable, type PaymentEvent, type RefundEvent, type SubscriptionEvent } from "../domain/commerce";

type JobData = { event: PaymentEvent | RefundEvent | SubscriptionEvent } | { expire: true } | { settle: true };
const QUEUE = "eduflow-payments";

@Injectable()
export class PaymentQueue implements OnModuleInit, OnModuleDestroy {
  private queue?: Queue<JobData, void, string>;
  private worker?: Worker<JobData, void, string>;
  private queueConnection?: Redis;
  private workerConnection?: Redis;
  private nextWarning = 0;
  private readonly logger = new Logger(PaymentQueue.name);

  constructor(
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(CommerceService) private readonly commerce: CommerceService,
    @Inject(PaymentGateway) private readonly gateway: PaymentGateway,
    @Inject(SettlementService) private readonly settlements: SettlementService,
    @Inject(SubscriptionsService) private readonly subscriptions: SubscriptionsService,
  ) {}

  async onModuleInit() {
    if (!this.config.REDIS_URL || !this.gateway.configured) return;
    this.queueConnection = new Redis(this.config.REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 5000 });
    this.queueConnection.on("error", () => this.warn());
    this.queue = new Queue<JobData, void, string>(QUEUE, { connection: this.queueConnection });
    this.queue.on("error", () => this.warn());
    await this.queue.upsertJobScheduler("expire-orders", { every: 60_000 }, {
      name: "expire", data: { expire: true }, opts: { removeOnComplete: true, removeOnFail: 100 },
    });
    await this.queue.upsertJobScheduler("settle-orders", { every: this.config.NODE_ENV === "test" ? 1000 : 15_000 }, {
      name: "settle", data: { settle: true }, opts: { removeOnComplete: true, removeOnFail: 100 },
    });
    this.workerConnection = new Redis(this.config.REDIS_URL, { maxRetriesPerRequest: null });
    this.workerConnection.on("error", () => this.warn());
    this.worker = new Worker<JobData, void, string>(
      QUEUE, async ({ data }) => {
        if ("settle" in data) await this.settlements.sweep();
        else if ("expire" in data) await this.commerce.expire();
        else if ("outcome" in data.event) await this.commerce.process(data.event);
        else if ("kind" in data.event) await this.subscriptions.process(data.event);
        else await this.settlements.processRefund(data.event.orderId, true);
      },
      { connection: this.workerConnection, concurrency: 4 },
    );
    this.worker.on("error", () => this.warn());
    this.worker.on("failed", (job) => this.logger.warn(`Falha no processamento do job ${job?.id ?? "desconhecido"}.`));
  }

  async accept(payload: Buffer, signature: string) {
    const event = this.gateway.verify(payload, signature);
    if (!event) return { accepted: true };
    if (!this.queue) throw paymentUnavailable();
    try {
      const job = await this.queue.getJob(event.id);
      if (job && await job.isFailed()) await job.retry();
      else await this.queue.add("stripe-event", { event }, {
        jobId: event.id, attempts: 10, backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: { age: 86_400, count: 20_000 }, removeOnFail: { age: 604_800 },
      });
    } catch {
      throw paymentUnavailable();
    }
    return { accepted: true };
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    this.workerConnection?.disconnect();
    this.queueConnection?.disconnect();
  }

  private warn() {
    const now = Date.now();
    if (now < this.nextWarning) return;
    this.nextWarning = now + 30_000;
    this.logger.warn("Fila de pagamentos indisponível.");
  }
}
