import assert from "node:assert/strict";
import { verifyEmail } from "./support/notifications.mjs";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { hash } from "@node-rs/argon2";
import pg from "pg";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const database = process.env.EDUFLOW_TEST_DATABASE_URL;
const web = process.env.EDUFLOW_TEST_WEB;
const password = "CatalogoTeste42";
const criteria = Array(5).fill(true);

async function request(path, { cookie, body, method = body === undefined ? "GET" : "POST", status = 200 } = {}) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: { ...(cookie && { cookie }), ...(body !== undefined && { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(result)}`);
  return { ...result, cookie: response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ") };
}

async function seedAccounts() {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const passwordHash = await hash(password);
    const accounts = [];
    for (const role of ["INSTRUCTOR", "INSTRUCTOR", "ADMIN"]) {
      const id = randomUUID();
      const email = `catalogo-${id}@example.test`;
      await db.query(
        "INSERT INTO users (id, name, email, password_hash, role, terms_accepted_at, email_verified_at) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())",
        [id, "Pessoa de Teste", email, passwordHash, role],
      );
      accounts.push(email);
    }
    return accounts;
  } finally {
    await db.end();
  }
}

async function uploadMaterial(ownerPath, lessonId, cookie, bytes, type, name) {
  const upload = (await request(`${ownerPath}/lessons/${lessonId}/upload`, { cookie, body: { contentType: type }, status: 201 })).data;
  const form = new FormData();
  Object.entries(upload.fields).forEach(([key, value]) => form.append(key, value));
  form.append("file", new Blob([bytes], { type }), name);
  const response = await fetch(upload.url, { method: "POST", body: form });
  assert.ok(response.ok, await response.text());
  return { id: upload.id, name };
}

const signIn = async (email) => (await request("/auth/login", { body: { email, password, remember: false } })).cookie;

function emptyPdf() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 72 72] >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 4\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}

test("publica apenas a revisão atual e protege a autoria e o material privado", {
  skip: database ? false : "Defina EDUFLOW_TEST_DATABASE_URL para um banco de teste isolado.",
}, async () => {
  const accounts = await seedAccounts();
  const [owner, outsider, reviewer] = await Promise.all(accounts.map(signIn));
  const suffix = randomUUID().slice(0, 8);
  const title = `Banco de Dados para Concursos ${suffix}`;
  const info = {
    title, subtitle: "SQL e modelagem", area: "TI", examBoard: "FCC", hours: 12,
    description: "Curso de modelagem relacional e consultas SQL para concursos de tecnologia.",
    audience: "Candidatos a concursos públicos de tecnologia",
  };
  const instructor = "/instructor/courses";
  let course = (await request(instructor, { cookie: owner, body: info, status: 201 })).data;
  const courseId = course.id;
  const ownerPath = `${instructor}/${courseId}`;
  const admin = `/admin/courses/${courseId}`;
  const save = async (path, body, status = 200) =>
    (await request(`${ownerPath}/${path}`, { cookie: owner, method: "PUT", body: { ...body, revision: course.revision }, status })).data;
  const listing = (query = "") => request(`/courses?${query}`);

  await request(`${ownerPath}/draft`, { cookie: outsider, status: 404 });
  await request(`${admin}/review`, { cookie: owner, status: 403 });
  await save("submit", {}, 422);
  assert.equal((await listing(`q=${suffix}`)).data.meta.total, 0);

  const moduleId = randomUUID();
  const textId = randomUUID();
  const pdfId = randomUUID();
  const videoId = randomUUID();
  const linkId = randomUUID();
  const modules = [{ id: moduleId, title: "Modelagem", lessons: [
    { id: textId, title: "Chaves" }, { id: pdfId, title: "Resumo" }, { id: videoId, title: "Vídeo" }, { id: linkId, title: "Referência" },
  ] }];
  course = await save("structure", { modules });
  await request(`${ownerPath}/price`, { cookie: outsider, method: "PUT", body: { revision: course.revision, priceCents: 18900, installments: 3 }, status: 404 });
  course = await save("price", { priceCents: 18900, installments: 3 });
  await save("submit", {}, 422);
  const text = { title: "Chaves", kind: "TEXT", description: "", content: "Uma chave primária identifica uma linha.", freePreview: false, allowDownload: false };
  course = await save(`lessons/${textId}`, text);

  const pdf = emptyPdf();
  course = await save(`lessons/${pdfId}`, {
    title: "Resumo", kind: "PDF", description: "Material de revisão", content: "", freePreview: false, allowDownload: true,
    upload: await uploadMaterial(ownerPath, pdfId, owner, pdf, "application/pdf", "resumo.pdf"),
  });
  const mp4 = await readFile(new URL("./fixtures/catalog-sample.mp4", import.meta.url));
  course = await save(`lessons/${videoId}`, {
    title: "Vídeo", kind: "VIDEO", description: "", content: "", freePreview: true, allowDownload: false,
    upload: await uploadMaterial(ownerPath, videoId, owner, mp4, "video/mp4", "video.mp4"),
  });
  course = await save(`lessons/${linkId}`, {
    title: "Referência", kind: "LINK", description: "", content: "https://example.com/referencia", freePreview: false, allowDownload: false,
  });
  course = await save("submit", {});
  assert.equal(course.status, "REVIEW");

  const review = (await request(`${admin}/review`, { cookie: reviewer })).data;
  const attachment = review.modules[0].lessons[1];
  assert.equal(await fetch(attachment.assetUrl).then((response) => response.text()), pdf);
  const video = await fetch(review.modules[0].lessons[2].assetUrl);
  assert.deepEqual(Buffer.from(await video.arrayBuffer()), mp4);
  assert.equal(review.modules[0].lessons[3].content, "https://example.com/referencia");
  const unsigned = new URL(attachment.assetUrl);
  unsigned.search = "";
  assert.equal((await fetch(unsigned)).status, 403);
  await request(`${admin}/review`, { cookie: reviewer, body: { revision: review.revision, decision: "approve", comment: "", criteria: [false] }, status: 400 });
  const changes = await request(`${admin}/review`, {
    cookie: reviewer, body: { revision: review.revision, decision: "changes", comment: "Explique melhor a definição de chave primária." },
  });
  course = changes.data;
  assert.equal(course.status, "DRAFT");
  assert.match(course.reviewComment, /chave primária/);
  course = await save(`lessons/${textId}`, { ...text, content: "A chave primária é única e não aceita valores nulos." });
  course = await save("submit", {});

  const approve = (revision, status = 200) => request(`${admin}/review`, {
    cookie: reviewer, body: { revision, decision: "approve", comment: "", criteria }, status,
  });
  await approve(review.revision, 409);
  course = (await approve(course.revision)).data;
  assert.equal(course.status, "PUBLISHED");
  const notices = (await request("/me/notifications", { cookie: owner })).data.items;
  assert.deepEqual(notices.map(({ kind }) => kind).sort(), ["COURSE_APPROVED", "COURSE_CHANGES_REQUESTED"]);
  assert.deepEqual((await request("/me/notifications", { cookie: outsider })).data.items, []);
  await verifyEmail(accounts[0], "EduFlow | Curso aprovado");
  await verifyEmail(accounts[0], "EduFlow | Ajustes solicitados no curso");
  const market = await listing(`q=${suffix}&area=TI&banca=FCC&preco=150-300&pageSize=1`);
  assert.equal(market.data.meta.total, 1);
  assert.equal(market.data.items[0].priceCents, 18900);
  assert.equal((await listing(`q=${suffix}&preco=gratis`)).data.meta.total, 0);
  const slug = market.data.items[0].slug;
  const detail = (await request(`/courses/${slug}`)).data;
  assert.equal(detail.lessonsCount, 4);
  assert.equal(JSON.stringify(detail).includes("resumo.pdf"), false);
  if (web) {
    const publicPage = await fetch(`${web}/cursos/${slug}`);
    assert.equal(publicPage.status, 200);
    assert.ok((await publicPage.text()).includes(title));
    const wizard = await fetch(`${web}/instrutor/cursos/${courseId}/estrutura`, { headers: { cookie: owner } });
    assert.equal(wizard.status, 200);
    assert.ok((await wizard.text()).includes("Modelagem"));
  }

  assert.equal((await save("structure", { modules })).status, "PUBLISHED");
  course = await save("price", { priceCents: 19900, installments: 3 });
  assert.equal(course.status, "REVIEW");
  await request(`/courses/${slug}`, { status: 404 });
  course = (await approve(course.revision)).data;
  assert.equal(course.status, "PUBLISHED");
  await request(`${admin}/unpublish`, { cookie: reviewer, body: {} });
  await request(`/courses/${slug}`, { status: 404 });
});
