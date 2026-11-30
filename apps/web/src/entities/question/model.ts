export type QuestionOption = { letter: "A" | "B" | "C" | "D" | "E"; text: string };

export type Question = {
  id: string;
  board: string;
  year: number;
  organ: string;
  role: string;
  discipline: string;
  topic: string;
  statement: string;
  code?: string;
  options: QuestionOption[];
  correct: QuestionOption["letter"];
  comment: string;
  /** Taxa de acerto da plataforma (admin, T35). */
  accuracy: number;
  /** Último resultado do aluno nesta questão (T16). */
  lastResult?: "right" | "wrong";
};

export type PracticeSession = {
  title: string;
  /** Respostas anteriores nesta sessão: true = acertou. */
  history: boolean[];
  total: number;
  elapsed: string;
  questionId: string;
  stats: { correct: number; answered: number; subject: string; subjectRate: number; avgTime: string; goal: string };
};

export const MOCK_QUESTIONS: Question[] = [
  {
    id: "Q.0427",
    board: "FCC",
    year: 2025,
    organ: "TRT",
    role: "Analista Judiciário · TI",
    discipline: "Estruturas de dados",
    topic: "Pilhas",
    statement: "Considere o código Python abaixo, que usa uma lista como pilha. Qual é o valor impresso?",
    code: `p = []
for x in [3, 1, 4]:
    p.append(x)
p.pop()
p.append(5)
print(p[-1] + len(p))`,
    options: [
      { letter: "A", text: "7" },
      { letter: "B", text: "4" },
      { letter: "C", text: "8" },
      { letter: "D", text: "9" },
      { letter: "E", text: "6" },
    ],
    correct: "C",
    comment:
      "Depois do laço, a pilha é [3, 1, 4]. O pop() remove o topo (4) e o append(5) empilha o 5: [3, 1, 5]. O topo p[-1] vale 5 e len(p) vale 3, então o resultado é 5 + 3 = 8.",
    accuracy: 58,
  },
  {
    id: "Q.0426",
    board: "Vunesp",
    year: 2025,
    organ: "TJ-SP",
    role: "Escrevente",
    discipline: "Língua Portuguesa",
    topic: "Concordância",
    statement: "Assinale a alternativa em que a concordância verbal está de acordo com a norma-padrão.",
    options: [
      { letter: "A", text: "Fazem dois anos que o concurso foi anunciado." },
      { letter: "B", text: "Haviam muitas vagas abertas." },
      { letter: "C", text: "Existem candidatos que estudam há meses." },
      { letter: "D", text: "Houveram várias inscrições no último dia." },
      { letter: "E", text: "Deve haver candidatos que já estudaram o edital." },
    ],
    correct: "C",
    comment: "“Haver” no sentido de existir é impessoal; “existir” concorda com o sujeito. Por isso, a C está correta.",
    accuracy: 64,
  },
  {
    id: "Q.0425",
    board: "Vunesp",
    year: 2024,
    organ: "TJ-SP",
    role: "Escrevente",
    discipline: "Língua Portuguesa",
    topic: "Crase",
    statement: "Considerando o emprego do sinal indicativo de crase, assinale a alternativa correta.",
    options: [
      { letter: "A", text: "O servidor dirigiu-se à uma sala reservada." },
      { letter: "B", text: "Entregou o processo à juíza responsável." },
      { letter: "C", text: "Começou à estudar ontem." },
      { letter: "D", text: "Ficou frente à frente com o réu." },
      { letter: "E", text: "Assistiu à filmes sobre o tema." },
    ],
    correct: "B",
    comment: "Há crase antes de palavra feminina determinada por artigo regida pela preposição “a”: entregar algo a + a juíza.",
    accuracy: 49,
    lastResult: "wrong",
  },
  {
    id: "Q.0424",
    board: "Vunesp",
    year: 2024,
    organ: "TJ-SP",
    role: "Escrevente",
    discipline: "Língua Portuguesa",
    topic: "Pronomes",
    statement: "No trecho “os servidores, cujo trabalho foi elogiado”, o pronome relativo…",
    options: [
      { letter: "A", text: "indica posse e concorda com o termo seguinte." },
      { letter: "B", text: "retoma “servidores” e funciona como sujeito." },
      { letter: "C", text: "poderia ser substituído por “que o”." },
      { letter: "D", text: "exige artigo depois dele." },
      { letter: "E", text: "concorda com o antecedente." },
    ],
    correct: "A",
    comment: "“Cujo” indica posse e concorda em gênero e número com o termo que vem depois (trabalho).",
    accuracy: 71,
    lastResult: "right",
  },
  {
    id: "Q.0423",
    board: "Vunesp",
    year: 2023,
    organ: "TJ-SP",
    role: "Escrevente",
    discipline: "Língua Portuguesa",
    topic: "Pontuação",
    statement: "Assinale a alternativa em que a vírgula foi empregada corretamente.",
    options: [
      { letter: "A", text: "Os candidatos, estudaram muito." },
      { letter: "B", text: "Ontem, saiu o resultado da prova." },
      { letter: "C", text: "O edital publicado ontem, traz mudanças." },
      { letter: "D", text: "Estudou, e passou." },
      { letter: "E", text: "O juiz, determinou a citação." },
    ],
    correct: "B",
    comment: "A vírgula separa o adjunto adverbial deslocado para o início da oração.",
    accuracy: 66,
  },
];

export const MOCK_SESSION: PracticeSession = {
  title: "Estruturas de Dados · FCC",
  history: [true, false, true, true],
  total: 10,
  elapsed: "01:24",
  questionId: "Q.0427",
  stats: { correct: 3, answered: 4, subject: "FCC · Estruturas de dados", subjectRate: 75, avgTime: "1:24", goal: "3 / 20" },
};
