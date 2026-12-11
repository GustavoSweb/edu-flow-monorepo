import { Inject, Injectable } from "@nestjs/common";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PracticeExerciseSchema, type EnrollmentDto, type EnrolledCourseDto, type EnrolledLessonDto } from "@eduflow/contracts";
import { API_CONFIG, type ApiConfig } from "../../../config";
import { PrismaService } from "../../../prisma";
import { storageClient } from "../../../storage";
import { LearningError } from "../domain/enrollment";
import { summarizeProgress } from "../domain/progress";

const certificateStatus = { select: { issuedAt: true, revokedAt: true } } as const;

@Injectable()
export class LearningService {
  private readonly storage: ReturnType<typeof storageClient>;

  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) { this.storage = storageClient(config); }

  async list(userId: string): Promise<EnrollmentDto[]> {
    const items = await this.db.enrollment.findMany({
      where: { userId, revokedAt: null, accessUntil: { gt: new Date() } },
      distinct: ["courseId"],
      orderBy: [{ accessUntil: "desc" }, { id: "asc" }],
      include: {
        course: { select: { slug: true, title: true, examBoard: true, modules: { select: { _count: { select: { lessons: true } } } } } },
        _count: { select: { progress: true } },
        certificate: certificateStatus,
      },
    });
    return items.map(({ id, accessUntil, course, _count, certificate }) => ({
      enrollmentId: id, slug: course.slug, title: course.title, examBoard: course.examBoard, modulesCount: course.modules.length,
      accessUntil: accessUntil.toISOString(),
      progress: summarizeProgress(_count.progress, course.modules.reduce((sum, module) => sum + module._count.lessons, 0), certificate),
    }));
  }

  async course(userId: string, slug: string): Promise<EnrolledCourseDto> {
    const enrollment = await this.db.enrollment.findFirst({
      where: { userId, revokedAt: null, accessUntil: { gt: new Date() }, course: { slug } },
      orderBy: [{ accessUntil: "desc" }, { id: "asc" }],
      include: { certificate: certificateStatus, progress: { select: { lessonId: true } }, course: { select: {
        title: true, examBoard: true,
        modules: { orderBy: { position: "asc" }, select: {
          id: true, title: true, lessons: { orderBy: { position: "asc" }, select: { id: true, title: true } },
        } },
      } } },
    });
    if (!enrollment) throw new LearningError();
    const completedIds = new Set(enrollment.progress.map((lesson) => lesson.lessonId));
    const { title, examBoard } = enrollment.course;
    const modules = enrollment.course.modules.map((module) => ({
      ...module, lessons: module.lessons.map((lesson) => ({ ...lesson, completed: completedIds.has(lesson.id) })),
    }));
    const all = modules.flatMap((module) => module.lessons);
    return {
      enrollmentId: enrollment.id, slug, title, examBoard, modules, modulesCount: modules.length, accessUntil: enrollment.accessUntil.toISOString(),
      progress: summarizeProgress(all.filter((lesson) => lesson.completed).length, all.length, enrollment.certificate),
    };
  }

  async lesson(userId: string, slug: string, lessonId: string): Promise<EnrolledLessonDto> {
    const lesson = await this.db.lesson.findFirst({
      where: {
        id: lessonId,
        module: { course: { slug, enrollments: { some: { userId, revokedAt: null, accessUntil: { gt: new Date() } } } } },
      },
      include: { module: { select: { course: { select: {
        enrollments: {
          where: { userId, revokedAt: null, accessUntil: { gt: new Date() } },
          orderBy: [{ accessUntil: "desc" }, { id: "asc" }], take: 1,
          select: { accessUntil: true, _count: { select: { progress: { where: { lessonId } } } } },
        },
      } } } } },
    });
    const enrollment = lesson?.module.course.enrollments[0];
    if (!lesson || !enrollment) throw new LearningError();
    const seconds = Math.floor((enrollment.accessUntil.getTime() - Date.now()) / 1000);
    if (seconds < 1) throw new LearningError();
    const { title, description, kind, content, assetKey, assetName, allowDownload } = lesson;
    const assetUrl = assetKey ? await getSignedUrl(this.storage, new GetObjectCommand({
      Bucket: this.config.S3_BUCKET, Key: assetKey, ResponseCacheControl: "private, no-store",
      ResponseContentDisposition: "inline",
    }), { expiresIn: Math.min(900, seconds) }) : null;
    return { title, description, kind, content, assetUrl, assetName, allowDownload, completed: enrollment._count.progress > 0,
      practice: kind === "CODE" ? PracticeExerciseSchema.safeParse(lesson.practice).data : undefined };
  }
}
