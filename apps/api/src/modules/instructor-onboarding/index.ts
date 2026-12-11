import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity";
import { OnboardingService } from "./application/onboarding.service";
import { ApplicationRepository, SampleStorage } from "./domain/onboarding";
import { NotificationsModule } from "../notifications";
import { PrismaApplicationRepository } from "./infrastructure/prisma-application.repository";
import { S3SampleStorage } from "./infrastructure/s3-sample.storage";
import { ApplicantController, ReviewApplicationController } from "./presentation/onboarding.controller";

@Module({
  imports: [IdentityModule, NotificationsModule],
  controllers: [ApplicantController, ReviewApplicationController],
  providers: [
    OnboardingService,
    { provide: ApplicationRepository, useClass: PrismaApplicationRepository },
    { provide: SampleStorage, useClass: S3SampleStorage },
  ],
})
export class InstructorOnboardingModule {}
