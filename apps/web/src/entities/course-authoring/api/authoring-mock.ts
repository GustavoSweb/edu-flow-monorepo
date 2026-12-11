import type { CourseReviewDto } from "@eduflow/contracts";
import type { Tone } from "@/shared/ui";

export type CourseStatus = "PUBLISHED" | "REVIEW" | "DRAFT" | "UNPUBLISHED";
export const COURSE_STATUS: Record<CourseStatus, { label: string; tone: Tone }> = {
  PUBLISHED: { label: "Publicado", tone: "success" },
  REVIEW: { label: "Em revisão", tone: "warning" },
  DRAFT: { label: "Rascunho", tone: "neutral" },
  UNPUBLISHED: { label: "Despublicado", tone: "error" },
};

export type InstructorCourse = {
  id: string;
  slug: string;
  title: string;
  meta: string;
  status: CourseStatus;
  students?: number;
  revenueCents?: number;
  completion?: number;
};

export type PlatformCourse = { id: string; slug: string; title: string; meta: string; instructor: string; students: number; regular: boolean; status: CourseStatus };

export type DraftLesson = { id: string; title: string; kind: "video" | "pdf" | "questions" | "code" | "text" | "link"; length: string; configured?: boolean };
export type DraftModule = { id: string; title: string; lessons: DraftLesson[] };
export type Coupon = { code: string; discount: string; uses: string; validUntil: string; active: boolean };

export type CourseDraft = {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  audience?: string;
  revision?: number;
  reviewComment?: string | null;
  status?: CourseStatus;
  area: string;
  examBoard: string;
  hours: string;
  priceCents: number | null;
  monthlyPriceCents?: number | null;
  installments: number;
  modules: DraftModule[];
  coupons: Coupon[];
};

export type CourseReview = {
  id: string;
  title: string;
  revision?: number;
  ready?: boolean;
  draft?: CourseReviewDto;
  instructor: string;
  sentAt: string;
  items: { title: string; meta: string; ok: boolean }[];
  issue: { title: string; text: string };
  checklist: { label: string; ok: boolean }[];
  suggestedComment: string;
};

export const MOCK_INSTRUCTOR_COURSES: InstructorCourse[] = [
  { id: "c-1", slug: "escrevente-tecnico-judiciario-tj-sp", title: "Escrevente Técnico Judiciário — TJ-SP", meta: "12 módulos · 96 aulas", status: "PUBLISHED", students: 384, revenueCents: 5248000, completion: 44 },
  { id: "c-9", slug: "portugues-para-tribunais", title: "Português para Tribunais", meta: "6 módulos · 41 aulas", status: "PUBLISHED", students: 201, revenueCents: 1641000, completion: 52 },
  { id: "c-6", slug: "oficial-de-justica-tj-sp", title: "Oficial de Justiça — TJ-SP", meta: "8 módulos · 52 aulas", status: "PUBLISHED", students: 27, revenueCents: 0, completion: 38 },
  { id: "c-2", slug: "analista-judiciario-tj-rj", title: "Analista Judiciário — TJ-RJ", meta: "Aguardando revisão da equipe (até 3 dias úteis)", status: "REVIEW" },
];

export const MOCK_PLATFORM_COURSES: PlatformCourse[] = [
  { id: "c-1", slug: "escrevente-tecnico-judiciario-tj-sp", title: "Escrevente Técnico Judiciário — TJ-SP", meta: "Vunesp · Tribunais", instructor: "Ana Ribeiro", students: 384, regular: true, status: "PUBLISHED" },
  { id: "c-8", slug: "agente-policia-federal", title: "Agente de Polícia Federal", meta: "Cebraspe · Policiais", instructor: "Carlos Mendes", students: 512, regular: true, status: "PUBLISHED" },
  { id: "c-77", slug: "questoes-vazadas-trt-2026", title: "Questões vazadas TRT 2026", meta: "Sem banca · denunciado", instructor: "Usuário 4471", students: 12, regular: false, status: "PUBLISHED" },
  { id: "c-7", slug: "escriturario-banco-do-brasil", title: "Escriturário — Banco do Brasil", meta: "Cesgranrio · Bancários", instructor: "Paula Lima", students: 298, regular: true, status: "PUBLISHED" },
  { id: "c-2", slug: "analista-judiciario-tj-rj", title: "Analista Judiciário — TJ-RJ", meta: "FGV · Tribunais", instructor: "Ana Ribeiro", students: 0, regular: true, status: "REVIEW" },
  { id: "c-31", slug: "fiscal-de-rendas-sp", title: "Agente Fiscal de Rendas — SP", meta: "FCC · Fiscal", instructor: "Marcos Dias", students: 0, regular: true, status: "UNPUBLISHED" },
];

export const MOCK_COUPONS: Coupon[] = [
  { code: "EDITAL30", discount: "30%", uses: "42/100", validUntil: "31/12/2026", active: true },
  { code: "PRIMEIRA10", discount: "10%", uses: "118/∞", validUntil: "Sem prazo", active: true },
  { code: "BLACK50", discount: "50%", uses: "300/300", validUntil: "29/11/2025", active: false },
];

export const MOCK_DRAFT: CourseDraft = {
  id: "c-2",
  title: "Analista Judiciário — TJ-RJ",
  subtitle: "Teoria e questões comentadas da FGV para a área judiciária",
  description:
    "Curso completo para o cargo de Analista Judiciário do TJ-RJ, com aulas em vídeo, resumos em PDF, questões comentadas da FGV e simulados no formato da prova.",
  area: "Tribunais",
  examBoard: "FGV",
  hours: "70 h",
  priceCents: 21700,
  installments: 3,
  modules: [
    {
      id: "m-1",
      title: "Língua Portuguesa",
      lessons: [
        { id: "a-1", title: "Aula 1 · Ortografia e acentuação", kind: "video", length: "16 min" },
        { id: "a-2", title: "Resumo · Acentuação", kind: "pdf", length: "PDF" },
        { id: "a-3", title: "Questões FGV · Acentuação", kind: "questions", length: "10 q" },
      ],
    },
    { id: "m-2", title: "Direito Constitucional", lessons: [{ id: "a-4", title: "Aula 1 · Princípios fundamentais", kind: "video", length: "21 min" }] },
  ],
  coupons: MOCK_COUPONS,
};

export const MOCK_REVIEW: CourseReview = {
  id: "c-2",
  title: "Analista Judiciário — TJ-RJ",
  instructor: "Ana Ribeiro",
  sentAt: "09/11/2026",
  items: [
    { title: "Módulo 1 · Língua Portuguesa", meta: "3 aulas · 10 questões", ok: true },
    { title: "Módulo 2 · Direito Constitucional", meta: "2 aulas", ok: true },
    { title: "Questões próprias do curso", meta: "10 questões · 2 sem fonte informada", ok: false },
  ],
  issue: {
    title: "2 questões sem fonte",
    text: "Q.C-07 e Q.C-09 não informam órgão, ano e link da prova pública (RN-18). Peça ajuste antes de publicar.",
  },
  checklist: [
    { label: "Título e descrição fiéis ao conteúdo", ok: true },
    { label: "Capa e preço definidos", ok: true },
    { label: "Aulas com áudio e imagem adequados", ok: true },
    { label: "Questões com fonte pública", ok: false },
    { label: "Sem material de terceiros sem autorização", ok: true },
  ],
  suggestedComment: "Inclua órgão, ano e link da prova nas questões C-07 e C-09.",
};
