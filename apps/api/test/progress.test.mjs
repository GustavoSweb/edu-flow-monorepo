import assert from "node:assert/strict";
import { verifyEmail } from "./support/notifications.mjs";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { JwtService } from "@nestjs/jwt";
import pg from "pg";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const database = process.env.EDUFLOW_TEST_DATABASE_URL;
const jwtSecret = process.env.EDUFLOW_TEST_JWT_SECRET;
const web = process.env.EDUFLOW_TEST_WEB;
const artifact = process.env.EDUFLOW_TEST_CERTIFICATE_PDF;

async function request(path, { cookie, method = "GET", body, status = 200, key } = {}) {
  const response = await fetch(`${api}${path}`, {
    method, headers: {
      ...(cookie && { cookie }), ...(key && { "Idempotency-Key": key }),
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 500)}`);
  return JSON.parse(text).data;
}

async function user(db, name, role) {
  const id = randomUUID();
  const sid = randomUUID();
  await db.query(
    "INSERT INTO users (id, name, email, password_hash, role, terms_accepted_at, email_verified_at) VALUES ($1,$2,$3,$4,$5,NOW(),NOW())",
    [id, name, `completion-${id}@example.test`, "fixture-session-only", role],
  );
  await db.query(
    "INSERT INTO sessions (id,user_id,refresh_hash,remember,expires_at) VALUES ($1,$2,$3,false,(NOW() AT TIME ZONE 'UTC') + INTERVAL '1 hour')",
    [sid, id, randomUUID()],
  );
  const jwt = new JwtService({ secret: jwtSecret });
  const access = await jwt.signAsync({ sid, role }, { subject: id, issuer: "eduflow-api", audience: "eduflow-web", expiresIn: 3600 });
  return { id, cookie: `ef_session=${access}` };
}

async function courseFixture(db, ownerId, title, lessonCount) {
  const id = randomUUID();
  const slug = `conclusao-${id}`;
  const moduleId = randomUUID();
  await db.query(
    "INSERT INTO courses (id,owner_id,slug,title,subtitle,description,audience,area,exam_board,hours,price_cents,status,updated_at) VALUES ($1,$2,$3,$4,'Curso de teste','Descrição do curso para teste de conclusão.','Alunos de teste','TI','FCC',24,0,'PUBLISHED',NOW())",
    [id, ownerId, slug, title],
  );
  await db.query("INSERT INTO modules (id,course_id,title,position) VALUES ($1,$2,'Módulo de teste',0)", [moduleId, id]);
  const lessons = [];
  for (let index = 0; index < lessonCount; index++) {
    const lessonId = randomUUID();
    await db.query("INSERT INTO lessons (id,module_id,title,position,kind,content) VALUES ($1,$2,$3,$4,'TEXT','Material da aula')", [lessonId, moduleId, `Aula ${index + 1}`, index]);
    lessons.push(lessonId);
  }
  return { id, slug, lessons };
}

async function waitForCertificate(cookie) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const entries = await request("/me/certificates", { cookie });
    const entry = entries.find(({ status }) => status === "ISSUED");
    if (entry) return entry.certificate;
    await delay(200);
  }
  assert.fail("O PDF do certificado não terminou de ser emitido.");
}

test("registra conclusão concorrente e emite um PDF verificável somente aos 100%", {
  skip: database && jwtSecret ? false : "Configure o banco isolado e o segredo JWT de teste.",
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const instructor = await user(db, "João Antônio de Sá", "INSTRUCTOR");
    const student = await user(db, "Maria Júlia Gonçalves", "STUDENT");
    const stranger = await user(db, "Pessoa sem matrícula", "STUDENT");
    const title = "Análise de Sistemas e Gestão de Banco de Dados para Concursos Públicos de Tecnologia";
    const course = await courseFixture(db, instructor.id, title, 3);
    const other = await courseFixture(db, instructor.id, "Curso alheio", 1);
    const enrollmentPath = `/me/enrollments/${course.slug}`;
    const complete = (id, cookie, status = 200) => request(`${enrollmentPath}/lessons/${id}/complete`, { cookie, method: "POST", status });
    const [first, second, third] = course.lessons;
    await complete(first, student.cookie, 404);

    const { order } = await request("/orders", {
      cookie: student.cookie, method: "POST", status: 201, key: randomUUID(), body: { slug: course.slug, method: "FREE" },
    });
    assert.equal(order.status, "FREE");
    const active = await request(enrollmentPath, { cookie: student.cookie });
    assert.equal(active.progress.percent, 0);
    assert.equal(active.progress.total, 3);
    await complete(first, stranger.cookie, 404);
    await complete(other.lessons[0], student.cookie, 404);
    await complete(first, undefined, 401);

    const firstProgress = await complete(first, student.cookie);
    assert.deepEqual(firstProgress, { completed: 1, total: 3, percent: 33, certificate: null });
    assert.deepEqual(await complete(first, student.cookie), firstProgress);
    assert.equal((await request(`${enrollmentPath}/lessons/${first}`, { cookie: student.cookie })).completed, true);
    assert.deepEqual(await request("/me/certificates", { cookie: student.cookie }), []);

    const race = await Promise.all([complete(second, student.cookie), complete(third, student.cookie), complete(third, student.cookie)]);
    assert.equal(Math.max(...race.map(({ percent }) => percent)), 100);
    const certificate = await waitForCertificate(student.cookie);
    assert.match(certificate.code, /^[0-9A-F]{20}$/);
    assert.equal(certificate.student, "Maria Júlia Gonçalves");
    assert.equal(certificate.instructor, "João Antônio de Sá");
    assert.equal(certificate.course, title);
    assert.equal(certificate.hours, 24);

    const completeCourse = await request(enrollmentPath, { cookie: student.cookie });
    assert.deepEqual(completeCourse.progress, { completed: 3, total: 3, percent: 100, certificate: "ISSUED" });
    assert.ok(completeCourse.modules[0].lessons.every(({ completed }) => completed));
    const count = await db.query("SELECT count(*)::int AS n FROM certificates WHERE enrollment_id = $1", [active.enrollmentId]);
    assert.equal(count.rows[0].n, 1);
    const inbox = await request("/me/notifications", { cookie: student.cookie });
    assert.equal(inbox.items.filter(({ kind }) => kind === "CERTIFICATE_ISSUED").length, 1);
    assert.equal(inbox.items.filter(({ kind }) => kind === "ENROLLMENT_GRANTED").length, 1);
    await verifyEmail(`completion-${student.id}@example.test`, "EduFlow | Certificado emitido");

    const code = certificate.code;
    const verify = web ? `${web}/certificado/${code}` : null;
    const publicApi = process.env.EDUFLOW_TEST_WEBHOOK_API ?? api;
    const publicRecord = await fetch(`${publicApi}/certificates/${code.toLowerCase()}`);
    assert.equal(publicRecord.status, 200);
    const published = (await publicRecord.json()).data;
    assert.equal(published.student, certificate.student);
    assert.equal("email" in published, false);
    assert.equal("pdfKey" in published, false);
    if (verify) {
      const response = await fetch(verify);
      assert.equal(response.status, 200);
      assert.match(await response.text(), /Maria Júlia Gonçalves/);
      const ownerList = await fetch(`${web}/certificados`, { headers: { cookie: student.cookie } });
      assert.equal(ownerList.status, 200);
      assert.match(await ownerList.text(), /Baixar PDF/);
    }

    const path = `${api}/me/certificates/${code}/pdf`;
    const denied = await fetch(path, { redirect: "manual", headers: { cookie: stranger.cookie } });
    assert.equal(denied.status, 404);
    const download = await fetch(path, { redirect: "manual", headers: { cookie: student.cookie } });
    assert.equal(download.status, 302);
    const signed = new URL(download.headers.get("location"));
    const unsigned = new URL(signed);
    unsigned.search = "";
    assert.equal((await fetch(unsigned)).status, 403);
    const pdfResponse = await fetch(signed);
    assert.match(pdfResponse.headers.get("content-type"), /application\/pdf/);
    const pdf = Buffer.from(await pdfResponse.arrayBuffer());
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.ok(pdf.length > 3000);
    if (artifact) await writeFile(artifact, pdf);

    await db.query("UPDATE courses SET title='Título alterado após a emissão' WHERE id=$1", [course.id]);
    await db.query("UPDATE enrollments SET access_until = NOW() - INTERVAL '1 second' WHERE id=$1", [active.enrollmentId]);
    await complete(first, student.cookie, 404);
    const historical = await request("/me/certificates", { cookie: student.cookie });
    assert.equal(historical[0].certificate.course, title);
    assert.equal((await fetch(path, { redirect: "manual", headers: { cookie: student.cookie } })).status, 302);

    await db.query("UPDATE certificates SET revoked_at = NOW() WHERE code=$1", [code]);
    assert.equal((await fetch(`${publicApi}/certificates/${code}`)).status, 404);
    assert.equal((await fetch(path, { redirect: "manual", headers: { cookie: student.cookie } })).status, 404);
  } finally {
    await db.end();
  }
});
