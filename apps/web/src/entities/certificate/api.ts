import { fromApi } from "@/shared/api";
import { MOCK_CERTIFICATE_CARDS, MOCK_CERTIFICATES, type Certificate } from "./model";

export const getMyCertificates = () => fromApi("/me/certificates", () => MOCK_CERTIFICATE_CARDS);

/** Verificação pública pelo código (RN de certificado). */
export const getCertificate = (code: string) =>
  fromApi<Certificate | null>(`/certificates/${code}`, () => MOCK_CERTIFICATES.find((c) => c.code === code.toUpperCase()) ?? null);
