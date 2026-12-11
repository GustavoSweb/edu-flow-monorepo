import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity";
import { CertificatesModule } from "../certificates";
import { LearningService } from "./application/learning.service";
import { ProgressService } from "./application/progress.service";
import { ProgressRepository } from "./infrastructure/progress.repository";
import { LearningController } from "./presentation/learning.controller";

export { grantEnrollment } from "./infrastructure/grant-enrollment";
export { revokeEnrollment } from "./infrastructure/revoke-enrollment";

@Module({
  imports: [IdentityModule, CertificatesModule],
  controllers: [LearningController],
  providers: [LearningService, ProgressService, ProgressRepository],
})
export class LearningModule {}
