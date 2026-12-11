import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import PDFDocument from "pdfkit";
import type { CertificateSnapshot } from "../domain/certificate";

const require = createRequire(import.meta.url);
const regular = readFileSync(require.resolve("@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff"));
const bold = readFileSync(require.resolve("@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff"));
const ink = "#12373D";
const teal = "#18636A";
const muted = "#496165";
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" });

function fittedText(doc: PDFKit.PDFDocument, value: string, y: number, width: number, maxHeight: number, initialSize: number) {
  const options = { width, align: "center" as const };
  doc.font("bold").fillColor(ink).fontSize(initialSize);
  for (let size = initialSize; size > 12 && doc.heightOfString(value, options) > maxHeight; size--) {
    doc.fontSize(size - 1);
  }
  doc.text(value, (doc.page.width - width) / 2, y, options);
}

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

  const { width, height } = doc.page;
  doc.registerFont("regular", regular).registerFont("bold", bold);
  doc.rect(0, 0, width, height).fill("#F7FAF9");
  doc.rect(26, 26, width - 52, height - 52).lineWidth(1.4).stroke(teal);
  doc.rect(34, 34, width - 68, height - 68).lineWidth(0.4).stroke("#A2B8B7");
  doc.rect(width / 2 - 26, 91, 52, 3).fill(teal);

  const centered = (value: string, y: number) => doc.text(value, 64, y, { width: width - 128, align: "center" });
  doc.font("bold").fontSize(19).fillColor(teal);
  centered("EduFlow", 54);
  doc.fontSize(35).fillColor(ink);
  centered("Certificado de conclusão", 111);
  doc.font("regular").fontSize(14).fillColor(muted);
  centered("Certificamos que", 186);
  fittedText(doc, certificate.student, 210, width - 168, 78, 30);

  doc.font("regular").fontSize(14).fillColor(muted);
  centered("concluiu 100% do curso", 299);
  fittedText(doc, certificate.course, 325, width - 168, 86, 25);
  doc.font("regular").fontSize(13).fillColor(muted);
  centered(`${certificate.hours} h · ${certificate.modules} ${certificate.modules === 1 ? "módulo" : "módulos"} · ${date.format(certificate.completedAt)}`, 425);

  doc.moveTo(76, 467).lineTo(width - 76, 467).stroke("#A2B8B7");
  doc.font("bold").fontSize(11).fillColor(ink).text(certificate.instructor, 76, 481, { width: 355 });
  doc.font("regular").fontSize(9).fillColor(muted).text("Instrutor(a) responsável", 76, 516, { width: 355 });
  doc.font("bold").fontSize(11).fillColor(ink).text(certificate.code, width - 399, 481, { width: 323, align: "right" });
  doc.font("regular").fontSize(9).fillColor(teal).text("Verificar certificado no EduFlow", width - 399, 516, {
    width: 323, align: "right", link: url, underline: true,
  });
  doc.end();

  return done;
}
