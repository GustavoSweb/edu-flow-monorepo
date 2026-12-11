import type { CertificateDto, MyCertificateDto } from "@eduflow/contracts";
import { ApiRequestError, http } from "@/shared/api";
import { env } from "@/shared/config";
import { authenticatedHttp } from "@/shared/server-api";
import { MOCK_CERTIFICATE_CARDS, MOCK_CERTIFICATES, type Certificate, type CertificateCard } from "./model";

const day = (value: string) => new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export async function getMyCertificates(): Promise<{ cards: CertificateCard[]; enrolled: Set<string> }> {
  if (env.useMocks) return { cards: MOCK_CERTIFICATE_CARDS, enrolled: new Set() };
  const entries = await authenticatedHttp<MyCertificateDto[]>("/me/certificates");
  return {
    enrolled: new Set(entries.map((entry) => entry.enrollmentId)),
    cards: entries.map((entry) => {
      if (entry.status === "PENDING") return { kind: "generating", course: entry.course, enrollmentId: entry.enrollmentId };
      const { certificate } = entry;
      return {
        kind: "issued", course: certificate.course, meta: `${certificate.hours} h`, issuedAt: day(certificate.issuedAt),
        code: certificate.code, download: `/api/me/certificates/${certificate.code}/pdf`,
      };
    }),
  };
}

/** Verificação pública pelo código (RN de certificado). */
export async function getCertificate(code: string): Promise<Certificate | null> {
  if (env.useMocks) return MOCK_CERTIFICATES.find((certificate) => certificate.code === code.toUpperCase()) ?? null;
  try {
    const certificate = await http<CertificateDto>(`/certificates/${encodeURIComponent(code)}`, { cache: "no-store" });
    return {
      ...certificate,
      date: new Date(certificate.completedAt).toLocaleDateString("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }),
    };
  } catch (failure) {
    if (failure instanceof ApiRequestError && failure.status === 404) return null;
    throw failure;
  }
}
