import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity";
import { AssessmentService } from "./application/assessment.service";
import { AssessmentController, QuestionController } from "./presentation/assessment.controllers";

@Module({
  imports: [IdentityModule],
  controllers: [QuestionController, AssessmentController],
  providers: [AssessmentService],
})
export class AssessmentModule {}
