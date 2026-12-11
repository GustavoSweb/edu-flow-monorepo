import type { Prisma } from "../../../generated/prisma/client";

export async function revokeEnrollment(db: Prisma.TransactionClient, orderId: string, revokedAt: Date) {
  await db.enrollment.updateMany({ where: { orderId, revokedAt: null }, data: { revokedAt } });
}
