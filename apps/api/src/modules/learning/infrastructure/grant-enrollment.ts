import type { Prisma } from "../../../generated/prisma/client";
import { registerCertificate } from "../../certificates";
import { accessDeadline } from "../domain/enrollment";

/** O chamador usa a mesma transação que confirma o pedido. */
export async function grantEnrollment(
  db: Prisma.TransactionClient,
  order: { id: string; buyerId: string; courseId: string },
  confirmedAt: Date,
  recurringUntil?: Date,
) {
  const enrollment = await db.enrollment.create({
    data: {
      userId: order.buyerId, courseId: order.courseId, orderId: order.id,
      enrolledAt: confirmedAt, accessUntil: recurringUntil ?? accessDeadline(confirmedAt),
    },
  });
  const saved = await db.$executeRaw`
    INSERT INTO lesson_progress (enrollment_id, lesson_id, completed_at)
    SELECT ${enrollment.id}::uuid, p.lesson_id, min(p.completed_at)
    FROM lesson_progress p JOIN enrollments e ON e.id = p.enrollment_id
    JOIN lessons l ON l.id = p.lesson_id JOIN modules m ON m.id = l.module_id
    JOIN orders o ON o.id = e.order_id
    WHERE (e.revoked_at IS NOT NULL OR (${!!recurringUntil} AND o.subscription_id IS NOT NULL))
      AND e.enrolled_at <= ${confirmedAt} AND e.course_id = ${order.courseId}::uuid
      AND e.id <> ${enrollment.id}::uuid
      AND m.course_id = ${order.courseId}::uuid AND e.user_id = ${order.buyerId}::uuid
    GROUP BY p.lesson_id
  `;
  const restoredCompletion = saved > 0 && saved === await db.lesson.count({ where: { module: { courseId: order.courseId } } });
  if (restoredCompletion) {
    const { user, course } = await db.enrollment.findUniqueOrThrow({
      where: { id: enrollment.id },
      select: { user: true, course: { include: { owner: true, _count: { select: { modules: true } } } } },
    });
    await registerCertificate(db, enrollment.id, {
      completedAt: confirmedAt, student: user.name, course: course.title,
      instructor: course.owner.name, hours: course.hours, modules: course._count.modules,
    });
  }
  return { enrollment, restoredCompletion };
}
