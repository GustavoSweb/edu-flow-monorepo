export type CertificateCard =
  | { kind: "issued"; course: string; meta: string; issuedAt: string; code: string; download?: string }
  | { kind: "pending"; course: string; slug: string; progress: number }
  | { kind: "generating"; course: string; enrollmentId: string };

export type Certificate = {
  code: string;
  student: string;
  course: string;
  hours: number;
  questions?: number;
  practices?: number;
  modules: number;
  date: string;
  instructor: string;
};

export const MOCK_CERTIFICATE_CARDS: CertificateCard[] = [
  { kind: "issued", course: "Raciocínio Lógico do zero", meta: "FGV · 40 h", issuedAt: "02/10/2026", code: "EF-2026-4M8P-0112" },
  { kind: "pending", course: "Escrevente Técnico Judiciário — TJ-SP", slug: "escrevente-tecnico-judiciario-tj-sp", progress: 31 },
  { kind: "pending", course: "Português para Tribunais", slug: "portugues-para-tribunais", progress: 72 },
];

export const MOCK_CERTIFICATES: Certificate[] = [
  {
    code: "EF-2026-7K3Q-0427",
    student: "Maria Clara Souza",
    course: "Estruturas de Dados para Analista de TI",
    hours: 42,
    questions: 310,
    practices: 8,
    modules: 8,
    date: "6 de novembro de 2026",
    instructor: "Ana Ribeiro",
  },
  {
    code: "EF-2026-4M8P-0112",
    student: "Maria Clara Souza",
    course: "Raciocínio Lógico do zero",
    hours: 40,
    questions: 220,
    practices: 0,
    modules: 5,
    date: "2 de outubro de 2026",
    instructor: "Paula Lima",
  },
];
