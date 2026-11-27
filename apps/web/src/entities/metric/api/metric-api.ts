import { fromApi } from "@/shared/api";

const MONTHS = ["Mai", "Jun", "Jul", "Ago", "Set", "Out"];

export type Kpi = { label: string; value: string; delta?: string; down?: boolean };
type Series = { name: string; values: number[] };

const MOCK = {
  instructorHome: {
    kpis: [
      { label: "Receita", value: "R$ 8.420", delta: "12%" },
      { label: "Vendas", value: "47", delta: "9%" },
      { label: "Alunos ativos", value: "612" },
      { label: "Taxa de conclusão", value: "46%", delta: "6 p.p." },
    ] as Kpi[],
    recentSales: [
      { student: "João P.", course: "Escrevente Técnico Judiciário — TJ-SP", amountCents: 16700, method: "Pix", status: "PAID", when: "há 2 h" },
      { student: "Larissa M.", course: "Português para Tribunais", amountCents: 9700, method: "Cartão", status: "PAID", when: "há 5 h" },
      { student: "Rafael T.", course: "Escrevente Técnico Judiciário — TJ-SP", amountCents: 19700, method: "Pix", status: "PENDING", when: "ontem" },
    ],
  },
  instructorResults: {
    kpis: [
      { label: "Receita", value: "R$ 48.920", delta: "18% vs. período anterior" },
      { label: "Vendas", value: "612", delta: "11%" },
      { label: "Taxa de conclusão", value: "46%", delta: "6 p.p." },
      { label: "Conversão da página", value: "3,1%", delta: "0,4 p.p.", down: true },
    ] as Kpi[],
    months: MONTHS,
    revenue: [
      { name: "Escrevente TJ-SP", values: [3.1, 3.6, 4.0, 4.2, 4.6, 4.9] },
      { name: "Português p/ Tribunais", values: [2.1, 2.4, 2.7, 2.9, 3.0, 3.1] },
      { name: "Oficial de Justiça", values: [1.0, 1.2, 1.2, 1.5, 1.6, 1.6] },
    ] as Series[],
    completion: [
      { name: "Escrevente TJ-SP", values: [32, 38, 41, 47, 52, 58] },
      { name: "Português p/ Tribunais", values: [28, 30, 36, 35, 41, 44] },
      { name: "Oficial de Justiça", values: [18, 22, 25, 31, 30, 36] },
    ] as Series[],
  },
  adminOverview: {
    month: "Novembro de 2026",
    kpis: [
      { label: "Usuários", value: "4.812", delta: "8%" },
      { label: "Cursos publicados", value: "36" },
      { label: "Receita do mês", value: "R$ 61.230", delta: "14%" },
      { label: "Pedidos pendentes", value: "9" },
    ] as Kpi[],
    pendingApplications: 3,
  },
  adminMetrics: {
    kpis: [
      { label: "Receita", value: "R$ 312.400", delta: "18%" },
      { label: "Vendas", value: "1.904", delta: "11%" },
      { label: "Conclusão média", value: "43%", delta: "5 p.p." },
      { label: "Conversão", value: "2,8%", delta: "0,3 p.p.", down: true },
    ] as Kpi[],
    months: MONTHS,
    revenue: [
      { name: "Tribunais", values: [26, 29, 31, 34, 36, 38] },
      { name: "Policiais", values: [16, 17, 19, 21, 22, 24] },
      { name: "Bancários", values: [10, 12, 13, 14, 15, 16] },
    ] as Series[],
    completionByArea: [
      { label: "Tribunais", value: 46 },
      { label: "Policiais", value: 41 },
      { label: "Bancários", value: 44 },
      { label: "Fiscal", value: 38 },
      { label: "TI", value: 49 },
    ],
  },
  studentPerformance: {
    kpis: [
      { label: "Questões respondidas", value: "312", delta: "48 esta semana" },
      { label: "Acertos", value: "71%", delta: "4 p.p." },
      { label: "Tempo médio por questão", value: "1:24" },
      { label: "Sequência de estudo", value: "6 dias" },
    ] as Kpi[],
    byDiscipline: [
      { label: "Língua Portuguesa", value: 78 },
      { label: "Raciocínio lógico", value: 74 },
      { label: "Direito Processual Civil", value: 66 },
      { label: "Normas da Corregedoria", value: 61 },
      { label: "Informática", value: 58 },
      { label: "Crase (assunto)", value: 42, alert: true },
    ],
    weakest: { title: "Crase: 42% de acerto em 26 questões", text: "Reveja a aula de crase do Módulo 1 e responda um bloco de 10 questões só desse assunto." },
    byBoard: [
      { board: "Vunesp", questions: 248, rate: 73 },
      { board: "FGV", questions: 41, rate: 66 },
      { board: "FCC", questions: 23, rate: 61 },
    ],
  },
};

export const getInstructorHome = () => fromApi("/instructor/dashboard", () => MOCK.instructorHome);
export const getInstructorResults = () => fromApi("/instructor/results", () => MOCK.instructorResults);
export const getAdminOverview = () => fromApi("/admin/overview", () => MOCK.adminOverview);
export const getAdminMetrics = () => fromApi("/admin/metrics", () => MOCK.adminMetrics);
export const getStudentPerformance = () => fromApi("/me/performance", () => MOCK.studentPerformance);
