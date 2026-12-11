import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity";
import { CatalogService } from "./application/catalog.service";
import { CourseRepository, LessonStorage } from "./domain/course";
import { PrismaCourseRepository } from "./infrastructure/prisma-course.repository";
import { S3LessonStorage } from "./infrastructure/s3-lesson.storage";
import { PublicCatalogController, CourseAuthoringController, CourseReviewController } from "./presentation/catalog.controller";

@Module({
  imports: [IdentityModule],
  controllers: [PublicCatalogController, CourseAuthoringController, CourseReviewController],
  providers: [
    CatalogService,
    { provide: CourseRepository, useClass: PrismaCourseRepository },
    { provide: LessonStorage, useClass: S3LessonStorage },
  ],
})
export class CatalogModule {}
