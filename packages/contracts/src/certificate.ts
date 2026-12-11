export type CertificateDto = {
  code: string;
  student: string;
  course: string;
  instructor: string;
  hours: number;
  modules: number;
  completedAt: string;
  issuedAt: string;
};

export type MyCertificateDto =
  | { status: "PENDING"; course: string; slug: string; enrollmentId: string }
  | { status: "ISSUED"; certificate: CertificateDto; slug: string; enrollmentId: string };
