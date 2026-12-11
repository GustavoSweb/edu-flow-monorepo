import type { Metadata } from "next";
import { getMyCertificates } from "@/entities/certificate";
import { getEnrollments } from "@/entities/enrollment";
import { CertificateRefresh, CopyLinkButton } from "@/features/share-certificate";
import { env } from "@/shared/config";
import { ButtonLink, Container, IconUpload, PageHeader, ProgressBar, StatusPill } from "@/shared/ui";

export const metadata: Metadata = { title: "Meus certificados · EduFlow" };

/** T15: certificados emitidos e os que ficam disponíveis ao concluir. */
export async function MyCertificatesPage() {
  const [{ cards, enrolled }, courses] = await Promise.all([getMyCertificates(), env.useMocks ? [] : getEnrollments()]);
  for (const course of courses) {
    if (enrolled.has(course.enrollmentId)) continue;
    cards.push(course.progress.certificate
      ? { kind: "generating", course: course.title, enrollmentId: course.enrollmentId }
      : { kind: "pending", course: course.title, slug: course.slug, progress: course.progress.percent });
  }
  const generating = cards.some(({ kind }) => kind === "generating");
  return (
    <Container className="flex flex-col gap-6 py-10">
      <PageHeader eyebrow="Certificados" title="Meus certificados" subtitle="O certificado é gerado sozinho quando você conclui 100% de um curso." />
      {generating && <CertificateRefresh />}
      {cards.length === 0 && <p className="text-muted">Você ainda não tem certificados ou cursos com acesso ativo.</p>}
      <ul className="grid items-start gap-5 md:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) =>
          c.kind === "issued" ? (
            <li key={c.code} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-6 shadow-1">
              <StatusPill tone="success" className="self-start">
                Emitido em {c.issuedAt}
              </StatusPill>
              <h2 className="font-display text-xl font-bold">{c.course}</h2>
              <p className="text-sm text-muted">
                {c.meta} · código {c.code}
              </p>
              <div className="flex flex-wrap gap-2">
                {c.download ? (
                  <a className="inline-flex items-center gap-2 rounded-md bg-action px-4 py-2 font-semibold text-on-action" href={c.download}>
                    <IconUpload size={18} className="rotate-180" /> Baixar PDF
                  </a>
                ) : <ButtonLink href={`/certificado/${c.code}`}><IconUpload size={18} className="rotate-180" /> Baixar PDF</ButtonLink>}
                <CopyLinkButton path={`/certificado/${c.code}`} />
              </div>
            </li>
          ) : c.kind === "generating" ? (
            <li key={c.enrollmentId} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-6">
              <StatusPill tone="warning" className="self-start">Gerando PDF</StatusPill>
              <h2 className="font-display text-xl font-bold">{c.course}</h2>
              <p className="text-sm text-muted">O download aparece aqui assim que a emissão terminar.</p>
            </li>
          ) : (
            <li key={c.slug} className="flex flex-col gap-3 rounded-lg border border-border bg-sunken p-6">
              <StatusPill tone="neutral" className="self-start bg-transparent px-0">
                Disponível ao concluir
              </StatusPill>
              <h2 className="font-display text-xl font-bold text-muted">{c.course}</h2>
              <div className="flex items-center gap-3">
                <ProgressBar value={c.progress} label={`Progresso em ${c.course}`} className="bg-border" />
                <span className="font-mono text-xs">{c.progress}%</span>
              </div>
              <ButtonLink href={`/meus-cursos/${c.slug}`} variant="secondary" className="self-start">
                Continuar curso
              </ButtonLink>
            </li>
          ),
        )}
      </ul>
    </Container>
  );
}
