import { Inject, Injectable, Logger } from "@nestjs/common";
import type { ApplicationStatus, InstructorApplicationDto, InstructorApplicationInput } from "@eduflow/contracts";
import { applicationEventKey, NotificationDelivery } from "../../notifications";
import {
  ApplicationRepository, OnboardingError, SampleStorage, assertCanApply, retryAt,
  type Application, type Decision, type SampleContentType,
} from "../domain/onboarding";

const reviewWeekday = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "America/Sao_Paulo" });

function reviewDeadline(submittedAt: Date) {
  const date = new Date(submittedAt);
  for (let remaining = 5; remaining > 0;) {
    date.setUTCDate(date.getUTCDate() + 1);
    const weekday = reviewWeekday.format(date);
    if (weekday !== "Sat" && weekday !== "Sun") remaining--;
  }
  return date.toISOString();
}

function view(app: Application): InstructorApplicationDto {
  return {
    id: app.id,
    name: app.applicant.name,
    email: app.applicant.email,
    area: app.area,
    boards: app.boards,
    experience: app.experience,
    link: app.link,
    sample: { file: app.sampleFile, seconds: app.sampleSeconds },
    status: app.status,
    submittedAt: app.submittedAt.toISOString(),
    dueAt: reviewDeadline(app.submittedAt),
    decidedAt: app.decidedAt?.toISOString() ?? null,
    reason: app.reason,
    retryAt: app.status === "REJECTED" && app.decidedAt ? retryAt(app.decidedAt).toISOString() : null,
  };
}

@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);

  constructor(
    @Inject(ApplicationRepository) private readonly applications: ApplicationRepository,
    @Inject(SampleStorage) private readonly storage: SampleStorage,
    @Inject(NotificationDelivery) private readonly delivery: NotificationDelivery,
  ) {}

  async status(userId: string) {
    const app = await this.applications.latest(userId);
    return app && view(app);
  }

  async prepare(userId: string, contentType: SampleContentType) {
    assertCanApply(await this.applications.latest(userId), new Date());
    return this.storage.prepare(userId, contentType);
  }

  async submit(userId: string, input: InstructorApplicationInput) {
    assertCanApply(await this.applications.latest(userId), new Date());
    const sample = await this.storage.finalize(userId, input.sampleId);
    try {
      return view(await this.applications.submit(userId, input, sample));
    } catch (error) {
      if (error instanceof OnboardingError) {
        await this.storage.remove(sample.key).catch(() => this.logger.warn("Falha ao remover amostra sem candidatura."));
      }
      throw error;
    }
  }

  async list(status?: ApplicationStatus) {
    return (await this.applications.list(status)).map(view);
  }

  async detail(id: string) {
    const application = await this.applications.find(id);
    if (!application) throw new OnboardingError("APPLICATION_NOT_FOUND", "Solicitação não encontrada.");
    const dto = view(application);
    dto.sample.url = await this.storage.playback(application.sampleKey);
    return dto;
  }

  async decide(reviewerId: string, id: string, decision: Decision) {
    const application = await this.applications.decide(reviewerId, id, decision);
    return { application: view(application), emailSent: await this.delivery.deliver(applicationEventKey(id)) };
  }
}
