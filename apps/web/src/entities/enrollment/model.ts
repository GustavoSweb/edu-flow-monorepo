export type LessonKind = "video" | "pdf" | "questions" | "code";
export type LessonStatus = "done" | "current" | "todo";

export type Lesson = { id: string; title: string; kind: LessonKind; length: string; status: LessonStatus };
export type PlayerModule = { title: string; lessons: Lesson[]; done: number; total: number };

export type MyCourse = {
  slug: string;
  title: string;
  examBoard: string;
  modulesCount: number;
  questionsCount: number;
  progress: number;
  cover: string;
};

export type CoursePlayer = {
  slug: string;
  title: string;
  examBoard: string;
  area: string;
  lessonsCount: number;
  doneLessons: number;
  questionsCount: number;
  mockExamsCount: number;
  progress: number;
  modules: PlayerModule[];
  /** Índice do módulo aberto (o da aula atual). */
  currentModule: number;
  materials: string[];
};

export type LessonDetails = {
  id: string;
  courseSlug: string;
  courseTitle: string;
  progress: number;
  kind: LessonKind;
  moduleLabel: string;
  title: string;
  length: string;
  description: string;
  materials: { label: string; kind: "pdf" | "link" }[];
  prev?: { id: string; title: string };
  next?: { id: string; title: string };
  /** Só nas aulas de prática de código (T13 prática). */
  practice?: { file: string; runtime: string; starter: string; tests: string[]; intro: string[] };
};

export type StudentHome = {
  daysToExam: number;
  examName: string;
  resume: { slug: string; lessonId: string; title: string; context: string; module: number; modules: number; progress: number };
  dailyGoal: { done: number; total: number };
  nextMock: { title: string; meta: string };
};

const ESCREVENTE = "escrevente-tecnico-judiciario-tj-sp";
const ED = "estruturas-de-dados-analista-ti";

export const MOCK_MY_COURSES: MyCourse[] = [
  { slug: ESCREVENTE, title: "Escrevente Técnico Judiciário — TJ-SP", examBoard: "Vunesp", modulesCount: 12, questionsCount: 640, progress: 31, cover: "bg-petroleo-800" },
  { slug: "portugues-para-tribunais", title: "Português para Tribunais", examBoard: "Vunesp", modulesCount: 6, questionsCount: 300, progress: 72, cover: "bg-[#1f757b]" },
  { slug: "raciocinio-logico-do-zero", title: "Raciocínio Lógico do zero", examBoard: "FGV", modulesCount: 5, questionsCount: 220, progress: 100, cover: "bg-[#2a2825]" },
  { slug: ED, title: "Estruturas de Dados para Analista de TI", examBoard: "Cebraspe", modulesCount: 8, questionsCount: 310, progress: 46, cover: "bg-petroleo-900" },
];

export const MOCK_STUDENT_HOME: StudentHome = {
  daysToExam: 214,
  examName: "TJ-SP",
  resume: { slug: ESCREVENTE, lessonId: "l-3-5", title: "Escrevente Técnico Judiciário — TJ-SP", context: "Módulo 3 · Direito Processual Civil · Aula 5: Prazos processuais", module: 3, modules: 12, progress: 31 },
  dailyGoal: { done: 12, total: 20 },
  nextMock: { title: "Simulado Vunesp nº 3 · sábado, 9h", meta: "100 questões · 4h" },
};

const m3: Lesson[] = [
  { id: "l-3-1", title: "Jurisdição e ação", kind: "video", length: "18 min", status: "done" },
  { id: "l-3-2", title: "Competência", kind: "video", length: "22 min", status: "done" },
  { id: "l-3-3", title: "Resumo em PDF · Competência", kind: "pdf", length: "6 p.", status: "done" },
  { id: "l-3-4", title: "Atos processuais", kind: "video", length: "20 min", status: "done" },
  { id: "l-3-5", title: "Prazos processuais", kind: "video", length: "19 min", status: "current" },
  { id: "l-3-6", title: "Questões Vunesp · Prazos", kind: "questions", length: "15 q", status: "todo" },
  { id: "l-3-7", title: "Petição inicial", kind: "video", length: "24 min", status: "todo" },
];

const edModules: PlayerModule[] = [
  {
    title: "Listas",
    done: 4,
    total: 4,
    lessons: [
      { id: "ed-2-1", title: "Listas encadeadas", kind: "video", length: "14 min", status: "done" },
      { id: "ed-2-2", title: "Listas duplas", kind: "video", length: "11 min", status: "done" },
    ],
  },
  {
    title: "Pilhas e filas",
    done: 2,
    total: 5,
    lessons: [
      { id: "ed-3-1", title: "O que é uma pilha", kind: "video", length: "9 min", status: "done" },
      { id: "ed-3-2", title: "Pilha com lista", kind: "video", length: "12 min", status: "done" },
      { id: "ed-3-3", title: "Prática: inverter texto", kind: "code", length: "~10 min", status: "current" },
      { id: "ed-3-4", title: "Filas e deque", kind: "video", length: "13 min", status: "todo" },
      { id: "ed-3-5", title: "Questões FCC · Pilhas", kind: "questions", length: "10 q", status: "todo" },
    ],
  },
  { title: "Árvores", done: 0, total: 6, lessons: [] },
];

export const MOCK_PLAYERS: Record<string, CoursePlayer> = {
  [ESCREVENTE]: {
    slug: ESCREVENTE,
    title: "Escrevente Técnico Judiciário — TJ-SP",
    examBoard: "Vunesp",
    area: "Tribunais",
    lessonsCount: 96,
    doneLessons: 30,
    questionsCount: 640,
    mockExamsCount: 8,
    progress: 31,
    currentModule: 2,
    materials: ["Edital comentado (PDF)", "Cronograma de 16 semanas", "Mapa de revisões"],
    modules: [
      { title: "Língua Portuguesa", done: 14, total: 14, lessons: [] },
      { title: "Matemática e raciocínio lógico", done: 10, total: 10, lessons: [] },
      { title: "Direito Processual Civil", done: 4, total: 12, lessons: m3 },
      { title: "Normas da Corregedoria", done: 0, total: 8, lessons: [] },
    ],
  },
  [ED]: {
    slug: ED,
    title: "Estruturas de Dados para Analista de TI",
    examBoard: "Cebraspe",
    area: "TI",
    lessonsCount: 42,
    doneLessons: 19,
    questionsCount: 310,
    mockExamsCount: 4,
    progress: 46,
    currentModule: 1,
    materials: ["Guia de Python para concursos (PDF)", "Tabela de complexidade"],
    modules: edModules,
  },
};

export const MOCK_LESSONS: Record<string, LessonDetails> = {
  "l-3-5": {
    id: "l-3-5",
    courseSlug: ESCREVENTE,
    courseTitle: "Escrevente Técnico Judiciário — TJ-SP",
    progress: 31,
    kind: "video",
    moduleLabel: "Módulo 3 · Aula 5 de 12",
    title: "Prazos processuais",
    length: "19 min",
    description:
      "Contagem de prazos no CPC: dias úteis, termo inicial, prazos em dobro e como a Vunesp costuma cobrar o tema. A aula conta como concluída quando você assiste pelo menos 90% do vídeo (RN-16).",
    materials: [
      { label: "Resumo · Prazos processuais (PDF, 6 páginas)", kind: "pdf" },
      { label: "Arts. 218 a 232 do CPC (planalto.gov.br)", kind: "link" },
    ],
    prev: { id: "l-3-4", title: "Atos processuais" },
    next: { id: "l-3-6", title: "Questões Vunesp" },
  },
  "ed-3-3": {
    id: "ed-3-3",
    courseSlug: ED,
    courseTitle: "Estruturas de Dados para Analista de TI",
    progress: 46,
    kind: "code",
    moduleLabel: "Módulo 3 · Aula 3 de 5",
    title: "Prática: inverter um texto com pilha",
    length: "~10 min",
    description: "",
    materials: [],
    prev: { id: "ed-3-2", title: "Pilha com lista" },
    next: { id: "ed-3-4", title: "Filas e deque" },
    practice: {
      file: "inverter.py",
      runtime: "Python 3.12",
      intro: [
        "Uma pilha segue a regra **último a entrar, primeiro a sair**. Se você empilhar as letras de um texto e depois desempilhar todas, elas saem na ordem inversa.",
        "Complete a função inverter usando append() para empilhar e pop() para desempilhar. Depois clique em Executar.",
      ],
      starter: `def inverter(texto):
    pilha = []
    for letra in texto:
        pilha.append(letra)
    resultado = ""
    while pilha:
        resultado += pilha.pop()
    return resultado
print(inverter("edital"))  # esperado: latide`,
      tests: ['inverter("edital") retorna "latide"', 'inverter("") retorna ""', "Usa append() e pop()"],
    },
  },
};
