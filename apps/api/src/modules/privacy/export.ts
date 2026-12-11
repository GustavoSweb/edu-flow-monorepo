import type { Prisma } from "../../generated/prisma/client";

// Explicit selections keep credentials, storage keys and provider internals out of the download.
export function personalData(db: Prisma.TransactionClient, id: string) {
  return db.user.findUniqueOrThrow({ where: { id }, select: {
    id: true, name: true, email: true, role: true, createdAt: true, termsAcceptedAt: true, emailVerifiedAt: true, blockedAt: true,
    sessions: { select: { remember: true, expiresAt: true } },
    subscriptions: { select: { id: true, status: true, monthlyCents: true, paidThrough: true, createdAt: true,
      course: { select: { title: true, slug: true } } } },
    instructorApplications: { select: { id: true, area: true, boards: true, experience: true, link: true, sampleFile: true, sampleSeconds: true,
      status: true, termsAcceptedAt: true, submittedAt: true, decidedAt: true, reason: true } },
    orders: { select: { id: true, courseTitle: true, originalCents: true, discountCents: true, totalCents: true, method: true, status: true,
      createdAt: true, expiresAt: true, confirmedAt: true, canceledAt: true, paymentFailedAt: true,
      refund: { select: { id: true, status: true, reason: true, details: true, note: true, automatic: true, progress: true, requestedAt: true, resolvedAt: true } } } },
    enrollments: { select: { id: true, orderId: true, courseId: true, course: { select: { title: true } }, enrolledAt: true, accessUntil: true, revokedAt: true,
      progress: { select: { lessonId: true, lesson: { select: { title: true } }, completedAt: true } },
      certificate: { select: { code: true, student: true, course: true, hours: true, modules: true, completedAt: true, issuedAt: true, revokedAt: true } } } },
    assessmentAttempts: { select: { id: true, mode: true, startedAt: true, expiresAt: true, finishedAt: true,
      items: { select: { questionId: true, position: true, answer: { select: { answeredAt: true, timeSpentS: true,
        option: { select: { letter: true, text: true } } } } } } } },
    codeSubmissions: { select: { id: true, lessonId: true, code: true, status: true, testsPassed: true, testsTotal: true,
      stdout: true, stderr: true, durationMs: true, executedAt: true } },
    notifications: { select: { id: true, kind: true, title: true, message: true, href: true, createdAt: true, readAt: true, sentAt: true } },
    courses: { select: { id: true, title: true, slug: true, area: true, status: true, createdAt: true } },
    authoredQuestions: { select: { id: true, statement: true, explanation: true, createdAt: true } },
    payouts: { select: { id: true, grossCents: true, platformFeeCents: true, gatewayFeeCents: true, netCents: true,
      status: true, scheduledFor: true, transferredAt: true } },
    privacyRequests: { select: { id: true, status: true, requestedAt: true, updatedAt: true, note: true } },
  } });
}
