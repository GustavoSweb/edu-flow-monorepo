import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma";
import { registerCertificate } from "../../certificates";
import { LearningError } from "../domain/enrollment";
import { summarizeProgress } from "../domain/progress";

@Injectable()
export class ProgressRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  complete(userId: string, slug: string, lessonId: string) {
    return this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
      await db.$queryRaw`SELECT id FROM courses WHERE slug = ${slug} FOR SHARE`;
      const enrollment = await db.enrollment.findFirst({
        where: { userId, revokedAt: null, accessUntil: { gt: new Date() }, course: { slug } },
        orderBy: [{ accessUntil: "desc" }, { id: "asc" }],
        include: {
          user: { select: { name: true } },
          course: { select: { title: true, hours: true, owner: { select: { name: true } }, _count: { select: { modules: true } } } },
        },
      });
      if (!enrollment) throw new LearningError();

      const locked = await db.$queryRaw<Array<{ id: string }>>`SELECT id FROM enrollments WHERE id = ${enrollment.id}::uuid AND revoked_at IS NULL FOR UPDATE`;
      const completedAt = new Date();
      if (!locked.length || enrollment.accessUntil <= completedAt) throw new LearningError();
      const courseLessons = { module: { courseId: enrollment.courseId } };
      const lesson = await db.lesson.findFirst({ where: { id: lessonId, ...courseLessons }, select: { id: true } });
      if (!lesson) throw new LearningError();

      await db.lessonProgress.createMany({ data: { enrollmentId: enrollment.id, lessonId, completedAt }, skipDuplicates: true });
      const total = await db.lesson.count({ where: courseLessons });
      const completed = await db.lessonProgress.count({ where: { enrollmentId: enrollment.id, lesson: courseLessons } });

      const certificate = total > 0 && completed === total
        ? await registerCertificate(db, enrollment.id, {
          completedAt, student: enrollment.user.name, course: enrollment.course.title,
          instructor: enrollment.course.owner.name, hours: enrollment.course.hours, modules: enrollment.course._count.modules,
        })
        : await db.certificate.findUnique({ where: { enrollmentId: enrollment.id } });
      return { enrollmentId: enrollment.id, progress: summarizeProgress(completed, total, certificate) };
    });
  }
}
