export class CertificateNotFound extends Error {
  constructor() { super("Certificado indisponível."); }
}

export type CertificateSnapshot = {
  student: string; course: string; instructor: string; hours: number; modules: number; completedAt: Date;
};
