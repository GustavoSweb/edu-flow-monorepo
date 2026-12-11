import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCertificate } from "@/entities/certificate";
import { Container, FlowLine, Logo, LogoSymbol } from "@/shared/ui";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const cert = await getCertificate((await params).code);
  return { title: cert ? `Certificado ${cert.code} · EduFlow` : "Certificado não encontrado · EduFlow" };
}

/** T15c: certificado com verificação pública pelo código. */
export async function CertificatePage({ params }: Props) {
  const cert = await getCertificate((await params).code);
  if (!cert) notFound();

  return (
    <main id="conteudo" className="py-10">
      <Container>
        <article className="relative mx-auto max-w-[1100px] border border-border bg-bg p-3 shadow-2">
          <div className="flex flex-col gap-8 border border-border-strong px-8 py-10 sm:px-14">
            <div className="flex items-start justify-between gap-6">
              <Logo />
              <span aria-hidden="true" className="grid size-32 place-items-center rounded-full border-[3px] border-origin">
                <span className="grid size-20 place-items-center rounded-full border-2 border-dotted border-origin">
                  <LogoSymbol size={40} />
                </span>
              </span>
            </div>
            <div className="flex flex-col gap-4">
              <p className="font-mono text-xs font-semibold tracking-[0.14em] text-action uppercase">Certificado de conclusão</p>
              <h1 className="font-display text-5xl font-bold tracking-tight">Curso concluído.</h1>
              <p className="text-lg text-muted">Certificamos que</p>
              <p className="max-w-2xl border-b border-border-strong pb-3 font-display text-4xl font-bold">{cert.student}</p>
              <p className="max-w-3xl text-lg leading-relaxed">
                concluiu <strong>100%</strong> do curso <strong>{cert.course}</strong>, com carga horária de <strong>{cert.hours} horas</strong>
                {cert.questions ? `, incluindo ${cert.questions} questões${cert.practices ? ` e ${cert.practices} práticas de código` : ""}` : ""}, em <strong>{cert.date}</strong>.
              </p>
            </div>
            <div className="mx-auto w-full max-w-xl">
              <FlowLine total={cert.modules + 1} done={cert.modules + 1} label={`${cert.modules} de ${cert.modules} módulos concluídos`} />
            </div>
            <div className="grid items-end gap-8 sm:grid-cols-3">
              <div className="border-t border-border-strong pt-2">
                <p className="font-mono text-[11px] tracking-[0.1em] text-muted uppercase">
                  {cert.modules} de {cert.modules} módulos concluídos
                </p>
                <p className="font-semibold">{cert.instructor}</p>
                <p className="text-sm text-muted">Instrutor(a) responsável</p>
              </div>
              <div className="border-t border-border-strong pt-2">
                <p className="font-semibold">EduFlow</p>
                <p className="text-sm text-muted">Plataforma emissora</p>
              </div>
              <div className="text-right text-sm">
                <p className="text-muted">Código de verificação</p>
                <p className="font-mono font-bold tracking-[0.06em]">{cert.code}</p>
                <p className="text-muted">Certificado verificado pelo EduFlow</p>
              </div>
            </div>
            <p className="text-center text-[11px] text-muted">
              Plataforma desenvolvida no curso de Análise e Desenvolvimento de Sistemas · AESA-CESA, Arcoverde-PE. Este certificado é emitido pela
              plataforma EduFlow e pelo instrutor, não pela instituição.
            </p>
          </div>
        </article>
      </Container>
    </main>
  );
}
