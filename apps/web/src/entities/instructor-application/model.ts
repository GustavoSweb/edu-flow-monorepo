export type ApplicationStatus = "REVIEW" | "APPROVED" | "REJECTED";

export type InstructorApplication = {
  id: string;
  name: string;
  email: string;
  area: string;
  boards: string;
  experience: string;
  summary: string;
  link: string;
  sample: { file: string; length: string; url?: string };
  sentAt: string;
  sentTime: string;
  dueLabel: string;
  dueTone: "warning" | "error";
  status: ApplicationStatus;
  reviewedAt?: string;
  decidedAt?: string;
  reason?: string;
  retryFrom?: string;
  retryAt?: string;
};

export const MOCK_APPLICATIONS: InstructorApplication[] = [
  {
    id: "sol-1",
    name: "Ana Ribeiro",
    email: "ana.ribeiro@email.com",
    area: "Tribunais",
    boards: "Vunesp, FGV",
    summary: "Aprovada no TJ-SP; 5 anos de docência",
    experience: "Analista judiciária aprovada no TJ-SP (2019). Professora de Português para concursos há 5 anos, com turmas presenciais e online.",
    link: "linkedin.com/in/ana-ribeiro-concursos",
    sample: { file: "amostra-crase-ana-ribeiro.mp4", length: "9 min 40 s" },
    sentAt: "09/11/2026",
    sentTime: "10:42",
    dueLabel: "Faltam 5 dias",
    dueTone: "warning",
    status: "REVIEW",
  },
  {
    id: "sol-2",
    name: "Carlos Mendes",
    email: "carlos.m@email.com",
    area: "Policiais",
    boards: "Cebraspe",
    summary: "Ex-agente da PF; autor de apostilas",
    experience: "Agente da Polícia Federal por 12 anos. Autor de apostilas de legislação especial para concursos policiais.",
    link: "youtube.com/@carlosmendes",
    sample: { file: "amostra-legislacao-carlos.mp4", length: "8 min 12 s" },
    sentAt: "08/11/2026",
    sentTime: "16:20",
    dueLabel: "Faltam 4 dias",
    dueTone: "warning",
    status: "REVIEW",
  },
  {
    id: "sol-3",
    name: "Bruno Alves",
    email: "bruno.a@email.com",
    area: "TI",
    boards: "FCC, Cebraspe",
    summary: "Analista de TI no TRT; mestrado em computação",
    experience: "Analista de TI no TRT-2 desde 2018, mestre em Ciência da Computação. Monitor de Estruturas de Dados na graduação.",
    link: "github.com/brunoalves",
    sample: { file: "amostra-pilhas-bruno.mp4", length: "9 min 05 s" },
    sentAt: "05/11/2026",
    sentTime: "09:10",
    dueLabel: "Vence hoje",
    dueTone: "error",
    status: "REVIEW",
  },
];

/** Solicitação da aluna logada (T41), nos dois estados do protótipo. */
export const MOCK_MY_APPLICATION: Record<"review" | "rejected", InstructorApplication> = {
  review: { ...MOCK_APPLICATIONS[0]!, name: "Maria Clara Souza", dueLabel: "até 16/11/2026" },
  rejected: {
    ...MOCK_APPLICATIONS[0]!,
    name: "Maria Clara Souza",
    status: "REJECTED",
    reviewedAt: "10/11/2026",
    decidedAt: "11/11/2026 · 15:10",
    reason: "a aula de amostra está sem áudio a partir do minuto 3",
    retryFrom: "09/12/2026",
  },
};
