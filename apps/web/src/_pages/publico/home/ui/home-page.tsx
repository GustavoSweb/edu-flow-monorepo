import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { CatalogQuerySchema, type Area } from "@eduflow/contracts";
import { getCourses } from "@/entities/course";
import { env } from "@/shared/config";
import { ButtonLink, Container, IconBook, IconCertificate, IconChart, IconClock, IconQuestion, IconSearch, inputClass } from "@/shared/ui";
import { SiteFooter } from "@/widgets/site-footer";
import { SiteHeader } from "@/widgets/site-header";
import { FeaturedCourses } from "./featured-courses";

export const metadata: Metadata = {
  title: "EduFlow · Cursos on-line de instrutores independentes",
  description: "Encontre cursos on-line, compare preços e conteúdos e aprenda no seu ritmo com instrutores independentes.",
};

const categories: { area: Area; title: string; description: string }[] = [
  { area: "TI", title: "Tecnologia", description: "Programação, dados e ferramentas digitais" },
  { area: "Negócios", title: "Negócios", description: "Gestão, finanças e empreendedorismo" },
  { area: "Design", title: "Design", description: "Interfaces e comunicação visual" },
  { area: "Idiomas", title: "Idiomas", description: "Vocabulário e conversação" },
  { area: "Educação", title: "Educação", description: "Didática e práticas de ensino" },
  { area: "Saúde", title: "Saúde", description: "Formação e atualização profissional" },
];

const steps = [
  { icon: IconBook, title: "Escolha seu curso", description: "Confira o conteúdo, o instrutor, a carga horária e o preço na página do curso." },
  { icon: IconChart, title: "Estude no seu ritmo", description: "Acesse suas aulas em Meus cursos e acompanhe o que já concluiu." },
  { icon: IconCertificate, title: "Conclua e baixe o certificado", description: "Ao completar todas as aulas, seu certificado fica disponível na plataforma." },
];

const examFeatures = [
  { icon: IconQuestion, title: "Banco de questões", description: "Encontre questões de provas anteriores e filtre por banca, disciplina e ano." },
  { icon: IconClock, title: "Simulados cronometrados", description: "Monte seu simulado e pratique no tempo de prova." },
  { icon: IconChart, title: "Desempenho por disciplina", description: "Acompanhe seus acertos e identifique o que precisa revisar." },
];

export async function HomePage() {
  if (!env.useMocks) await connection();
  const { items } = await getCourses(CatalogQuerySchema.parse({}));
  const featuredCourses = [...items.filter((course) => !course.examBoard), ...items.filter((course) => course.examBoard)];

  return (
    <>
      <SiteHeader />
      <main id="conteudo">
        <section className="border-b border-border bg-surface">
          <Container className="grid items-center gap-10 py-12 lg:grid-cols-2 lg:py-16">
            <div className="flex flex-col items-start gap-6">
              <h1 className="max-w-xl font-display text-5xl leading-[1.05] font-bold tracking-tight sm:text-6xl">
                Encontre o próximo curso para você.
              </h1>
              <p className="max-w-lg text-lg text-muted">
                Aprenda com instrutores independentes em áreas como tecnologia, negócios, design e idiomas.
              </p>
              <form action="/cursos" role="search" className="flex w-full max-w-xl flex-col gap-2 sm:flex-row">
                <label htmlFor="busca-home" className="sr-only">Buscar no catálogo</label>
                <div className="relative min-w-0 flex-1">
                  <IconSearch className="pointer-events-none absolute inset-y-0 left-4 my-auto text-muted" />
                  <input id="busca-home" name="q" maxLength={80} placeholder="O que você quer aprender?" className={`${inputClass} border-border-strong pl-12`} />
                </div>
                <button type="submit" className="rounded-md bg-action px-5 py-3 font-semibold whitespace-nowrap text-on-action hover:bg-action-hover">
                  Buscar cursos
                </button>
              </form>
              <Link href="/cursos" className="font-semibold text-link underline underline-offset-4">Explorar todo o catálogo</Link>
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-action-soft">
              <Image src="/images/home-learning.webp" alt="Aluna estudando com um notebook e fazendo anotações" fill preload sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" />
            </div>
          </Container>
        </section>

        <section aria-labelledby="areas">
          <Container className="flex flex-col gap-6 py-12">
            <h2 id="areas" className="font-display text-3xl font-bold">Explore por categoria</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map(({ area, title, description }) => (
                <li key={area}>
                  <Link href={`/cursos?area=${encodeURIComponent(area)}`} className="group flex h-full items-center justify-between gap-4 rounded-lg border border-border bg-surface p-5 text-fg no-underline transition-colors hover:border-action hover:bg-action-soft">
                    <span className="flex flex-col gap-1">
                      <span className="font-display text-lg font-bold">{title}</span>
                      <span className="text-sm text-muted">{description}</span>
                    </span>
                    <span aria-hidden="true" className="text-lg text-link transition-transform group-hover:translate-x-1">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Container>
        </section>

        <section aria-labelledby="destaques">
          <Container className="flex flex-col gap-6 pb-14">
            <FeaturedCourses courses={featuredCourses} />
          </Container>
        </section>

        <section id="simulados" aria-labelledby="concursos" className="scroll-mt-20 border-y border-border bg-action-soft">
          <Container className="grid gap-8 py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-center lg:gap-12">
            <div className="flex max-w-md flex-col items-start gap-4">
              <h2 id="concursos" className="font-display text-3xl font-bold sm:text-4xl">Preparação para concursos</h2>
              <p className="text-muted">Use as ferramentas de estudo da EduFlow para praticar com provas anteriores e planejar sua revisão.</p>
              <ButtonLink href="/questoes">Acessar módulo de concursos</ButtonLink>
            </div>
            <ul className="grid gap-3 sm:grid-cols-3">
              {examFeatures.map(({ icon: Icon, title, description }) => (
                <li key={title} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                  <Icon aria-hidden="true" className="mb-1 text-link" />
                  <h3 className="font-display text-lg leading-tight font-bold">{title}</h3>
                  <p className="text-sm text-muted">{description}</p>
                </li>
              ))}
            </ul>
          </Container>
        </section>

        <section aria-labelledby="como-funciona" className="border-y border-border bg-surface">
          <Container className="flex flex-col gap-7 py-12">
            <h2 id="como-funciona" className="font-display text-3xl font-bold">Como funciona</h2>
            <ol className="grid gap-7 md:grid-cols-3">
              {steps.map(({ icon: Icon, title, description }) => (
                <li key={title} className="flex flex-col gap-2">
                  <Icon className="mb-2 text-link" />
                  <h3 className="font-display text-xl font-bold">{title}</h3>
                  <p className="text-muted">{description}</p>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        <section aria-labelledby="instrutores">
          <Container className="py-12">
            <div className="flex flex-col items-start justify-between gap-6 rounded-xl bg-petroleo-900 p-8 text-white md:flex-row md:items-center md:p-10">
              <div>
                <h2 id="instrutores" className="font-display text-3xl font-bold">Ensine e venda seus cursos</h2>
                <p className="mt-2 max-w-xl text-white/85">Organize suas aulas, defina o preço e acompanhe as vendas pelo painel do instrutor.</p>
              </div>
              <ButtonLink href="/quero-ser-instrutor" variant="accent" className="shrink-0">Quero ser instrutor</ButtonLink>
            </div>
          </Container>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
