import type { Prisma } from "../../../generated/prisma/client";

export async function revokeCertificate(db: Prisma.TransactionClient, orderId: string, revokedAt: Date) {
  await db.certificate.updateMany({ where: { enrollment: { orderId }, revokedAt: null }, data: { revokedAt } });
}
