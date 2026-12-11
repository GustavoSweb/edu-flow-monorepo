import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { JwtService } from "@nestjs/jwt";
import pg from "pg";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const database = process.env.EDUFLOW_TEST_DATABASE_URL;
const jwtSecret = process.env.EDUFLOW_TEST_JWT_SECRET;
const web = process.env.EDUFLOW_TEST_WEB;

async function cookieFor(db, role) {
  const id = randomUUID();
  const sid = randomUUID();
  await db.query(
    "INSERT INTO users (id,name,email,password_hash,role,terms_accepted_at,email_verified_at) VALUES ($1,'Avaliação de teste',$2,'fixture',$3,NOW(),NOW())",
    [id, `assessment-${id}@example.test`, role],
  );
  await db.query(
    "INSERT INTO sessions (id,user_id,refresh_hash,remember,expires_at) VALUES ($1,$2,$3,false,(NOW() AT TIME ZONE 'UTC') + INTERVAL '1 hour')",
    [sid, id, randomUUID()],
  );
  const jwt = new JwtService({ secret: jwtSecret });
  return `ef_session=${await jwt.signAsync({ sid, role }, { subject: id, issuer: "eduflow-api", audience: "eduflow-web", expiresIn: 3600 })}`;
}

test("cadastra questões oficiais, corrige treinos e simulados e consolida o desempenho", {
  skip: database && jwtSecret ? false : "Configure o banco isolado e o segredo JWT de teste.",
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const student = await cookieFor(db, "STUDENT");
    const instructor = await cookieFor(db, "INSTRUCTOR");
    const admin = await cookieFor(db, "ADMIN");
    async function call(path, { cookie = student, method = "GET", body, status = 200 } = {}) {
      const response = await fetch(`${api}${path}`, {
        method, headers: { cookie, ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body),
      });
      const text = await response.text();
      assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 500)}`);
      return JSON.parse(text).data;
    }
    const topic = `Assunto ${randomUUID()}`;
    const base = {
      board: "FCC", organ: "Tribunal de Justiça", role: "Analista", discipline: "Língua Portuguesa", topic, year: 2025,
      statement: "Assinale a opção correta para esta questão.", options: ["Uma", "Duas", "Três", "Quatro", "Cinco"], correctIndex: 2,
      explanation: "A terceira opção é a correta.", sourceUrl: "https://www.fcc.org.br/prova-oficial.pdf",
    };
    const create = (cookie, body, status = 201) => call("/questions", { cookie, method: "POST", body, status });
    await create(student, base, 403);
    await create(admin, { ...base, sourceUrl: undefined }, 400);
    const first = await create(instructor, base);
    await create(admin, { ...base, statement: "Enunciado da segunda questão de teste." });
    const filters = { topic, board: "FCC", year: 2025 };
    const filtered = `/questions?${new URLSearchParams(filters)}`;
    const bank = await call(filtered);
    assert.equal(bank.total, 2);
    assert.ok(bank.facets.topics.includes(topic));
    assert.ok(bank.items.every((item) => !("correctIndex" in item) && !("explanation" in item)));
    const start = (mode, extra) => call("/me/assessments", { method: "POST", status: 201, body: { mode, count: 2, filters, ...extra } });
    const path = (attempt) => `/me/assessments/${attempt.id}`;
    const answer = (attempt, id, selected) => call(`${path(attempt)}/answers/${id}`, { method: "PUT", body: { selected } });
    const practice = await start("PRACTICE", { count: 1, questionId: first.id });
    assert.equal(practice.items[0].feedback, null);
    assert.equal(practice.expiresAt, null);
    const completedPractice = await answer(practice, first.id, 2);
    assert.equal(completedPractice.items[0].feedback.explanation, base.explanation);
    assert.equal(completedPractice.result.score, 100);
    assert.equal((await call(filtered)).items.find(({ id }) => id === first.id).lastResult, "RIGHT");
    assert.equal((await answer(practice, first.id, 0)).items[0].selected, 2);

    const mock = await start("MOCK", { minutes: 5 });
    assert.equal(Date.parse(mock.expiresAt) - Date.parse(mock.startedAt), 300_000);
    assert.equal(new Set(mock.items.map(({ id }) => id)).size, 2);
    await call(path(mock), { cookie: instructor, status: 404 });
    const chosen = mock.items[0].id;
    await answer(mock, chosen, 2);
    const saved = await answer(mock, chosen, 0);
    assert.equal(saved.items[0].selected, 0);
    assert.ok(saved.items.every(({ feedback }) => feedback === null));
    assert.equal(saved.result, null);
    assert.equal((await call("/me/performance")).answered, 1);

    const result = await call(`${path(mock)}/finish`, { method: "POST" });
    assert.deepEqual(result.result, { correct: 0, answered: 1, total: 2, score: 0 });
    assert.equal(result.items[0].feedback.correctIndex, 2);
    assert.ok(result.items[1].feedback);
    assert.deepEqual((await call(`${path(mock)}/finish`, { method: "POST" })).result, result.result);

    const expired = await start("MOCK", { minutes: 5, count: 1 });
    await db.query("UPDATE assessment_attempts SET expires_at = NOW() - INTERVAL '1 second' WHERE id = $1", [expired.id]);
    const closed = await answer(expired, expired.items[0].id, 2);
    assert.equal(closed.finishedAt, closed.expiresAt);
    assert.equal(closed.result.answered, 0);
    assert.equal(closed.items[0].selected, null);
    const perf = await call("/me/performance");
    assert.deepEqual([perf.answered, perf.correct, perf.rate, perf.completedMocks], [2, 1, 50, 2]);
    assert.equal(perf.byDiscipline[0].label, base.discipline);
    assert.equal(perf.byBoard[0].label, base.board);
    assert.deepEqual(perf.review, { label: topic, errors: 1 });
    assert.equal(perf.recent.length, 3);

    if (web) {
      for (const [route, expected, cookie] of [
        [`/questoes?topic=${encodeURIComponent(topic)}`, "Banco de questões", student],
        [`/questoes/resolver?sessao=${mock.id}`, "Resultado", student],
        ["/desempenho", "Prioridade de revisão", student],
        ["/admin/questoes", "Nova questão", admin],
        ["/instrutor/questoes/nova", "Link da prova oficial", instructor],
      ]) {
        const response = await fetch(`${web}${route}`, { headers: { cookie }, redirect: "manual" });
        assert.equal(response.status, 200, route);
        assert.ok((await response.text()).includes(expected), route);
      }
    }
  } finally {
    await db.end();
  }
});
