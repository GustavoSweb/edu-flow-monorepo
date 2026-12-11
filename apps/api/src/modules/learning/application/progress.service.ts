import { Inject, Injectable } from "@nestjs/common";
import { CertificateQueue } from "../../certificates";
import { ProgressRepository } from "../infrastructure/progress.repository";

@Injectable()
export class ProgressService {
  constructor(
    @Inject(ProgressRepository) private readonly repository: ProgressRepository,
    @Inject(CertificateQueue) private readonly certificates: CertificateQueue,
  ) {}

  async complete(userId: string, slug: string, lessonId: string) {
    const { enrollmentId, progress } = await this.repository.complete(userId, slug, lessonId);
    if (progress.certificate === "PENDING") await this.certificates.dispatch(enrollmentId);
    return progress;
  }
}
