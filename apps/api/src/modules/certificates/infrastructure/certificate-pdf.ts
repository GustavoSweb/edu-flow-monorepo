import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import PDFDocument from "pdfkit";
import logo from "../assets/logo.png";
import seal from "../assets/selo-conclusao.png";
import type { CertificateSnapshot } from "../domain/certificate";

const require = createRequire(import.meta.url);
const fonts = {
  display: readFileSync(require.resolve("@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff")),
  brand: readFileSync(require.resolve("@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff")),
  brandRegular: readFileSync(require.resolve("@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-400-normal.woff")),
  body: readFileSync(require.resolve("@fontsource/instrument-sans/files/instrument-sans-latin-400-normal.woff")),
  strong: readFileSync(require.resolve("@fontsource/instrument-sans/files/instrument-sans-latin-700-normal.woff")),
  mono: readFileSync(require.resolve("@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff")),
  monoMedium: readFileSync(require.resolve("@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff")),
};

const artboard = { width: 1123, height: 794 };
const palette = {
  paper: "#FAF8F3", ink: "#1C1B19", muted: "#5C5850", subtle: "#7E796E",
  line: "#D1CCBF", teal: "#145E64", lime: "#CDE832",
};
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" });

export async function renderCertificate(certificate: CertificateSnapshot & { code: string }, url: string) {
  const doc = new PDFDocument({
    size: "A4", layout: "landscape", margin: 0,
    info: { Title: "Certificado de conclusão EduFlow", Author: "EduFlow", CreationDate: certificate.completedAt },
  });
  const bytes: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => bytes.push(chunk));
    doc.once("end", () => resolve(Buffer.concat(bytes)));
    doc.once("error", reject);
  });

  const x = (position: number) => position * doc.page.width / artboard.width;
  const y = (position: number) => position * doc.page.height / artboard.height;
  for (const [name, font] of Object.entries(fonts)) doc.registerFont(name, font);

  doc.rect(0, 0, doc.page.width, doc.page.height).fill(palette.paper);
  doc.rect(x(20), y(20), x(1083), y(754)).lineWidth(x(1)).stroke(palette.line);

  doc.image(Buffer.from(logo), x(72), y(64), { width: x(37) });
  doc.font("brand").fontSize(x(25.6)).fillColor(palette.ink)
    .text("Edu", x(117), y(70), { continued: true, characterSpacing: x(-0.77) });
  doc.font("brandRegular").text("Flow", { continued: false });
  doc.image(Buffer.from(seal), x(901), y(64), { width: x(150) });

  doc.font("mono").fontSize(x(12)).fillColor(palette.teal)
    .text("CERTIFICADO DE CONCLUSÃO", x(72), y(247.75), { characterSpacing: x(1.68), lineBreak: false });
  doc.font("display").fontSize(x(54)).fillColor(palette.ink)
    .text("Curso concluído.", x(72), y(276), { characterSpacing: x(-1.89), lineBreak: false });
  doc.font("body").fontSize(x(20)).fillColor(palette.muted)
    .text("Certificamos que", x(72), y(363), { lineBreak: false });

  doc.font("brand").fontSize(x(40)).fillColor(palette.ink);
  const nameOptions = { width: x(760), characterSpacing: x(-0.8), lineBreak: false };
  const nameWidth = doc.widthOfString(certificate.student, nameOptions);
  if (nameWidth > nameOptions.width) doc.fontSize(x(40) * nameOptions.width / nameWidth);
  doc.text(certificate.student, x(72), y(398), nameOptions);
  doc.rect(x(72), y(454), x(760), y(2)).fill(palette.line);

  const bodyOptions = { width: x(760), lineGap: y(5) };
  const hours = `${certificate.hours} ${certificate.hours === 1 ? "hora" : "horas"}`;
  const completedAt = date.format(certificate.completedAt);
  const summary = `concluiu 100% do curso ${certificate.course}, com carga horária de ${hours}, em ${completedAt}.`;
  let summarySize = 20;
  doc.font("strong").fontSize(x(summarySize));
  while (summarySize > 10 && doc.heightOfString(summary, bodyOptions) > y(90)) {
    doc.fontSize(x(--summarySize));
  }
  doc.font("body").fillColor("#3F3C37")
    .text("concluiu ", x(72), y(480), { ...bodyOptions, continued: true });
  doc.font("strong").fillColor(palette.ink).text("100%", { continued: true });
  doc.font("body").fillColor("#3F3C37").text(" do curso ", { continued: true });
  doc.font("strong").fillColor(palette.ink).text(certificate.course, { continued: true });
  doc.font("body").fillColor("#3F3C37").text(", com carga horária de ", { continued: true });
  doc.font("strong").fillColor(palette.ink)
    .text(hours, { continued: true });
  doc.font("body").fillColor("#3F3C37").text(", em ", { continued: true });
  doc.font("strong").fillColor(palette.ink).text(completedAt, { continued: true });
  doc.font("body").text(".", { continued: false });

  const progressY = Math.max(y(618), doc.y + y(19));
  const firstDot = 180;
  const finish = 726;
  doc.rect(x(firstDot), progressY - y(1.5), x(finish - firstDot), y(3)).fill(palette.teal);
  const dots = Math.max(1, Math.min(certificate.modules, 16));
  for (let index = 0; index < dots; index++) {
    doc.circle(x(firstDot + index * (finish - firstDot) / dots), progressY, x(8)).fill(palette.teal);
  }
  doc.roundedRect(x(finish - 6), progressY - y(11), x(12), y(22), x(3))
    .lineWidth(x(2)).fillAndStroke(palette.lime, palette.ink);
  doc.font("monoMedium").fontSize(x(12)).fillColor(palette.subtle)
    .text(`${certificate.modules} DE ${certificate.modules} ${certificate.modules === 1 ? "MÓDULO CONCLUÍDO" : "MÓDULOS CONCLUÍDOS"}`,
      x(72), progressY + y(30), { characterSpacing: x(0.48), lineBreak: false });

  for (const [left, primary, secondary] of [
    [72, certificate.instructor, "Instrutor(a) responsável"],
    [393, "EduFlow", "Plataforma emissora"],
  ] as const) {
    doc.moveTo(x(left), y(672.52)).lineTo(x(left + 281), y(672.52)).lineWidth(x(1)).stroke("#2A2825");
    doc.font("strong").fillColor(palette.ink);
    doc.fontSize(x(16));
    const labelWidth = doc.widthOfString(primary);
    if (labelWidth > x(281)) doc.fontSize(x(16) * x(281) / labelWidth);
    doc.text(primary, x(left), y(687), { lineBreak: false });
    doc.font("body").fontSize(x(14)).fillColor(palette.muted)
      .text(secondary, x(left), y(715), { lineBreak: false });
  }

  const verify = { width: x(337), align: "right" as const };
  doc.font("body").fontSize(x(12)).fillColor(palette.muted).text("Código de verificação", x(714), y(676), verify);
  doc.font("mono").fontSize(x(14)).fillColor(palette.ink)
    .text(certificate.code, x(714), y(692), { ...verify, characterSpacing: x(0.84) });
  doc.font("body").fontSize(x(12)).fillColor(palette.muted)
    .text("Verificar certificado no EduFlow", x(714), y(710), { ...verify, link: url });

  doc.font("body").fontSize(x(11)).fillColor(palette.subtle).text(
    "Plataforma desenvolvida no curso de Análise e Desenvolvimento de Sistemas · AESA-CESA, Arcoverde-PE. Este certificado é emitido pela plataforma EduFlow e pelo instrutor, não pela instituição.",
    x(72), y(747), { width: x(979), height: y(23) },
  );

  doc.end();
  return done;
}
