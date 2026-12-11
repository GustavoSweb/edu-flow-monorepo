import { randomBytes } from "node:crypto";
import type { Prisma } from "../../../generated/prisma/client";
import type { CertificateSnapshot } from "../domain/certificate";

export async function registerCertificate(db: Prisma.TransactionClient, enrollmentId: string, snapshot: CertificateSnapshot) {
  const code = randomBytes(10).toString("hex").toUpperCase();
  await db.certificate.createMany({
    data: { ...snapshot, code, enrollmentId, pdfKey: `certificates/${enrollmentId}/${code}.pdf` },
    skipDuplicates: true,
  });

  // A matrícula e o código são únicos. Uma colisão aleatória não pode confirmar a conclusão sem registrar a emissão.
  const certificate = await db.certificate.findUnique({ where: { enrollmentId } });
  if (!certificate) throw new Error("Não foi possível reservar um código único de certificado.");
  return certificate;
}
