import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CatalogQuerySchema } from "@eduflow/contracts";
import { getCourses } from "@/entities/course";
import { CodeBlock } from "@/entities/question";
import { env } from "@/shared/config";
import { cn } from "@/shared/lib";
import { ButtonLink, Container, IconBook, IconCertificate, IconChart, IconClock, IconQuestion, IconSearch, IconTile, Ponto, inputClass } from "@/shared/ui";
import { SiteFooter } from "@/widgets/site-footer";
import { SiteHeader } from "@/widgets/site-header";
import { FeaturedCourses } from "./featured-courses";

export const metadata: Metadata = {
  title: "EduFlow · Do edital à aprovação",
  description: "Cursos, questões comentadas por banca e simulados para concursos públicos.",
};

const POPULAR = ["TJ-SP", "Banco do Brasil", "Polícia Federal", "INSS"];
const BOARDS = ["FGV", "CEBRASPE", "FCC", "VUNESP", "CESGRANRIO", "IBFC", "QUADRIX"];
const AREAS = [
  { label: "Tribunais", meta: "TJs, TRTs, TRFs e tribunais superiores", href: "/cursos?area=Tribunais" },
  { label: "Bancários", meta: "Banco do Brasil, Caixa e BNB", href: "/cursos?area=Banc%C3%A1rios" },
  { label: "Policiais e segurança", meta: "PF, PRF, polícias civis e penais", href: "/cursos?area=Policiais" },
  { label: "Fiscal e controle", meta: "Receita, Sefaz e tribunais de contas", href: "/cursos?area=Fiscal" },
  { label: "Administrativo", meta: "INSS, prefeituras e agências", href: "/cursos?q=administrativo" },
  { label: "Educação", meta: "Professores e técnicos de ensino", href: "/cursos?q=educa%C3%A7%C3%A3o" },
  { label: "Saúde", meta: "Hospitais, Ebserh e secretarias", href: "/cursos?q=sa%C3%BAde" },
  { label: "Tecnologia da Informação", meta: "com prática de código", href: "/cursos?area=TI", highlight: true },
];
const TRAIL = [
  { title: "Estude", text: "Videoaulas e resumos em PDF organizados pelo último edital publicado." },
  { title: "Pratique", text: "Questões comentadas da sua banca logo depois de cada assunto." },
  { title: "Simule", text: "Simulados cronometrados no formato da prova, com nota por disciplina." },
];
const FEATURES = [
  { icon: IconQuestion, title: "Banco de questões por banca", text: "Filtre por banca, órgão, cargo, disciplina e ano." },
  { icon: IconClock, title: "Simulados cronometrados", text: "No tempo e no número de questões da prova real." },
  { icon: IconChart, title: "Desempenho por disciplina", text: "Veja onde você mais erra e o que revisar primeiro." },
  { icon: IconCertificate, title: "Certificado de conclusão", text: "Gerado sozinho quando você conclui 100% do curso." },
];
const FAQ = [
  { q: "Posso testar antes de comprar?", a: "Sim. Todo curso tem pelo menos uma aula gratuita e você pode responder questões do banco sem pagar nada." },
  { q: "Como funcionam os simulados?", a: "São cronometrados, seguem o número de questões e o estilo da banca e mostram a nota por disciplina no fim." },
  { q: "As questões são de provas anteriores?", a: "Sim. Usamos questões de provas oficiais já publicadas pelos órgãos, sempre com banca, ano e órgão informados." },
  { q: "Por quanto tempo tenho acesso ao curso?", a: "Por 12 meses a partir da compra. E você pode pedir reembolso em até 7 dias, sem justificar." },
  { q: "Como recebo o certificado?", a: "Ele é emitido automaticamente quando você conclui 100% das aulas e pode ser verificado por um código público." },
];

/** Folha de respostas do hero: o "gabarito em fluxo" da marca. */
function AnswerSheet() {
  const rows: (number | null)[] = [2, 0, 3, 1, null];
  return (
    <div aria-hidden="true" className="rounded-lg border border-border bg-surface p-6 shadow-2">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <p className="font-mono text-xs font-semibold tracking-[0.12em] text-muted uppercase">Folha de respostas</p>
        <p className="flex items-center gap-2 font-mono text-xs text-muted">
          <span className="size-2 rounded-full bg-action" /> Simulado Vunesp · 02:14:09
        </p>
      </div>
      <ol className="mt-4 flex flex-col gap-3">
        {rows.map((marked, i) => (
          <li key={i} className="flex items-center gap-3 sm:gap-4">
            <span className="w-6 font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
            {["A", "B", "C", "D", "E"].map((l, j) => (
              <span
                key={l}
                className={cn(
                  "grid size-8 place-items-center rounded-full border-2 font-mono text-xs",
                  marked === j ? (i === 3 ? "border-fg bg-accent font-bold text-on-accent" : "border-line-done bg-line-done text-white") : "border-line text-muted",
                )}
              >
                {l}
              </span>
            ))}
          </li>
        ))}
      </ol>
      <div className="mt-5 flex items-center gap-3 border-t border-border pt-4 text-sm text-muted">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
          <span className="block h-full w-[64%] rounded-full bg-action" />
        </span>
        64 de 100
      </div>
    </div>
  );
}

export async function HomePage() {
  if (!env.useMocks) await connection();
  const { items } = await getCourses(CatalogQuerySchema.parse({}));
  return (
    <>
      <SiteHeader />
      <main id="conteudo">
        <section className="border-b border-border bg-surface">
          <Container className="grid items-center gap-12 py-16 lg:grid-cols-[1.15fr_1fr] lg:py-20">
            <div className="flex flex-col gap-6">
              <p className="font-mono text-xs font-semibold tracking-[0.14em] text-muted uppercase">Concursos públicos na prática</p>
              <h1 className="font-display text-5xl font-bold tracking-tight sm:text-6xl">
                Do edital à <span className="marca-texto">aprovação</span>.
              </h1>
              <p className="max-w-xl text-lg text-muted">
                Cursos por órgão e cargo, questões comentadas da sua banca e simulados cronometrados. Para tribunais,
                bancos, polícias, área fiscal e TI.
              </p>
              <form action="/cursos" role="search" className="flex flex-col gap-2 sm:flex-row">
                <label htmlFor="busca-home" className="sr-only">
                  Qual concurso você vai prestar?
                </label>
                <span className="relative flex-1">
                  <IconSearch className="pointer-events-none absolute inset-y-0 left-4 my-auto text-muted" />
                  <input id="busca-home" name="q" placeholder="Qual concurso você vai prestar?" className={cn(inputClass, "border-border-strong pl-12")} />
                </span>
                <button type="submit" className="rounded-md bg-action px-6 py-3 font-semibold text-on-action hover:bg-action-hover">
                  Buscar cursos
                </button>
              </form>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">Mais buscados:</span>
                {POPULAR.map((p) => (
                  <Link key={p} href={`/cursos?q=${encodeURIComponent(p)}`} className="rounded-full border border-border-strong px-3 py-1 text-fg no-underline hover:border-muted">
                    {p}
                  </Link>
                ))}
              </div>
              <Link href="#questao-gratis" className="w-fit font-semibold text-link underline underline-offset-4">
                Responder uma questão grátis →
              </Link>
            </div>
            <AnswerSheet />
          </Container>
        </section>

        <section aria-label="Bancas" className="border-b border-border">
          <Container className="flex flex-wrap items-center justify-center gap-x-10 gap-y-3 py-6">
            <span className="text-sm text-muted">Questões das principais bancas</span>
            {BOARDS.map((b) => (
              <span key={b} className="font-mono text-sm font-bold tracking-[0.12em] text-muted">
                {b}
              </span>
            ))}
          </Container>
        </section>

        <section aria-labelledby="areas">
          <Container className="flex flex-col gap-8 py-16">
            <h2 id="areas" className="font-display text-3xl font-bold">
              Escolha a sua área
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {AREAS.map((a) => (
                <li key={a.label}>
                  <Link
                    href={a.href}
                    className={cn(
                      "flex h-full flex-col gap-2 rounded-lg border p-5 no-underline shadow-1 transition-shadow hover:shadow-2",
                      a.highlight ? "border-petroleo-800 bg-petroleo-800 text-white" : "border-border bg-surface text-fg",
                    )}
                  >
                    <span className="font-display text-lg font-bold">{a.label}</span>
                    <span className={cn("text-sm", a.highlight ? "text-accent" : "text-muted")}>{a.meta}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Container>
        </section>

        <section id="simulados" aria-labelledby="trilha" className="border-y border-border bg-surface">
          <Container className="flex flex-col gap-10 py-16">
            <h2 id="trilha" className="max-w-xl font-display text-3xl font-bold">
              Estude, pratique e simule — numa trilha só.
            </h2>
            <ol className="grid gap-8 md:grid-cols-3">
              {TRAIL.map((t, i) => (
                <li key={t.title} className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <Ponto state={i === 0 ? "feito" : i === 1 ? "cheio" : "vazio"} className="size-5" />
                    <span className="h-0.5 flex-1 bg-line" />
                  </div>
                  <p className="font-display text-xl font-bold">{t.title}</p>
                  <p className="text-muted">{t.text}</p>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        <section id="questao-gratis" aria-labelledby="preparacao">
          <Container className="grid items-start gap-12 py-16 lg:grid-cols-2">
            <div className="rounded-lg border border-border bg-surface p-6 shadow-1">
              <p className="font-mono text-xs font-semibold tracking-[0.1em] text-muted uppercase">Vunesp · 2025 · TJ-SP · Concordância</p>
              <p className="mt-3 font-semibold">Assinale a alternativa em que a concordância verbal está de acordo com a norma-padrão.</p>
              <ul className="mt-4 flex flex-col gap-2 text-[15px]">
                {["Haviam muitas vagas abertas.", "Existem candidatos que estudam há meses.", "Houveram várias inscrições no último dia."].map((o, i) => (
                  <li key={o} className={cn("flex items-center gap-3 rounded-md border px-3 py-2.5", i === 1 ? "border-success bg-success-soft" : "border-border")}>
                    <span className={cn("grid size-7 place-items-center rounded-full border-2 font-mono text-xs", i === 1 ? "border-success bg-success text-white" : "border-line")}>
                      {"ABC"[i]}
                    </span>
                    {o}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-muted">
                <strong className="text-success">Isso, alternativa B.</strong> “Existir” concorda com o sujeito; “haver” no sentido de existir é impessoal.
              </p>
              <ButtonLink href="/cadastro" size="sm" className="mt-5">
                Responder mais questões grátis
              </ButtonLink>
            </div>
            <div className="flex flex-col gap-8">
              <h2 id="preparacao" className="font-display text-3xl font-bold">
                Tudo o que a sua preparação precisa.
              </h2>
              <ul className="grid gap-6 sm:grid-cols-2">
                {FEATURES.map((f) => (
                  <li key={f.title} className="flex flex-col gap-3">
                    <IconTile>
                      <f.icon />
                    </IconTile>
                    <p className="font-semibold">{f.title}</p>
                    <p className="text-sm text-muted">{f.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          </Container>
        </section>

        <section aria-labelledby="ti" className="bg-petroleo-900 text-white">
          <Container className="grid items-center gap-10 py-16 lg:grid-cols-2">
            <div className="flex flex-col gap-5">
              <p className="font-mono text-xs font-semibold tracking-[0.14em] text-accent uppercase">Área de TI</p>
              <h2 id="ti" className="font-display text-3xl font-bold">
                Vai prestar concurso de TI? Pratique código no navegador.
              </h2>
              <p className="text-white/80">
                Estruturas de dados, banco de dados e programação com exercícios que rodam no próprio navegador e testes
                que dizem na hora se a sua solução está certa.
              </p>
              <ButtonLink href="/cursos?area=TI" variant="accent" className="w-fit">
                Ver cursos de TI
              </ButtonLink>
            </div>
            <CodeBlock code={'def inverter(texto):\n    pilha = list(texto)\n    return "".join(reversed(pilha))\n\nprint(inverter("edital"))  # latide'} className="border border-code-border" />
          </Container>
        </section>

        <section aria-labelledby="destaques">
          <Container className="flex flex-col gap-8 py-16">
            <FeaturedCourses courses={items} />
          </Container>
        </section>

        <section aria-labelledby="depoimentos" className="border-y border-border bg-surface">
          <Container className="flex flex-col gap-8 py-16">
            <h2 id="depoimentos" className="font-display text-3xl font-bold">
              Quem estuda no EduFlow
            </h2>
            <ul className="grid gap-4 md:grid-cols-3">
              {["Aprovada · Escrevente TJ-SP", "Aprovado · Agente PF", "Aprovada · Analista TI TRT"].map((who) => (
                <li key={who} className="flex flex-col gap-4 rounded-lg border border-dashed border-border-strong p-6">
                  <p className="text-muted">Espaço reservado para depoimentos reais de alunos aprovados, publicados com autorização.</p>
                  <p className="font-mono text-xs font-semibold tracking-[0.1em] text-muted uppercase">{who}</p>
                </li>
              ))}
            </ul>
          </Container>
        </section>

        <section aria-labelledby="instrutores">
          <Container className="py-16">
            <div className="flex flex-col items-start justify-between gap-6 rounded-lg bg-action-soft p-8 md:flex-row md:items-center">
              <div className="flex items-start gap-4">
                <IconTile className="bg-surface">
                  <IconBook />
                </IconTile>
                <div>
                  <h2 id="instrutores" className="font-display text-2xl font-bold">
                    Você ensina para concursos? Venda seus cursos aqui.
                  </h2>
                  <p className="mt-1 text-muted">Comissão de 20% por venda e repasse 8 dias depois, já fora do prazo de reembolso.</p>
                </div>
              </div>
              <ButtonLink href="/quero-ser-instrutor">Quero ser instrutor</ButtonLink>
            </div>
          </Container>
        </section>

        <section aria-labelledby="faq" className="border-t border-border bg-surface">
          <Container className="grid gap-10 py-16 lg:grid-cols-[1fr_2fr]">
            <h2 id="faq" className="font-display text-3xl font-bold">
              Perguntas frequentes
            </h2>
            <div className="flex flex-col">
              {FAQ.map((f) => (
                <details key={f.q} className="group border-b border-border py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span aria-hidden="true" className="text-xl text-muted transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-2 text-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </Container>
        </section>

        <section aria-labelledby="cta-final" className="bg-petroleo-800 text-white">
          <Container className="flex flex-col items-center gap-6 py-16 text-center">
            <h2 id="cta-final" className="font-display text-4xl font-bold">
              Sua próxima resposta certa começa agora.
            </h2>
            <ButtonLink href="/cadastro" variant="accent" size="lg">
              Criar conta grátis
            </ButtonLink>
          </Container>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
