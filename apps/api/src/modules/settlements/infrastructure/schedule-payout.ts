import type { Prisma } from "../../../generated/prisma/client";

export const DAY = 86_400_000;
export const transferGroup = (id: string) => `eduflow_${id}`;

export async function schedulePayout(db: Prisma.TransactionClient, order: {
  id: string; instructorId: string | null; totalCents: number;
}, paidAt: Date) {
  if (!order.instructorId || order.totalCents <= 0) return;
  const scheduledFor = new Date(paidAt.getTime() + 8 * DAY);
  await db.payout.createMany({
    data: {
      orderId: order.id, instructorId: order.instructorId, grossCents: order.totalCents,
      platformFeeCents: Math.round(order.totalCents * 0.2), scheduledFor, nextAttemptAt: scheduledFor,
    },
    skipDuplicates: true,
  });
}
