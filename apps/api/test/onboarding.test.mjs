import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import pg from "pg";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const mailpit = process.env.EDUFLOW_TEST_MAILPIT ?? "http://localhost:8025";
const database = process.env.EDUFLOW_TEST_DATABASE_URL;
const web = process.env.EDUFLOW_TEST_WEB;

async function request(path, { body, cookie, status = 200 } = {}) {
  const response = await fetch(`${api}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...(cookie && { cookie }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json();
  assert.equal(response.status, status, `${path}: ${JSON.stringify(payload)}`);
  return { ...payload, cookie: response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ") };
}

async function inbox(email) {
  const response = await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
  assert.ok(response.ok);
  return (await response.json()).messages;
}

async function register() {
  const email = `onboarding-${randomUUID()}@example.test`;
  const password = "TesteEduFlow42";
  const { data } = await request("/auth/register", { body: { name: "Usuária de Teste", email, password, acceptTerms: true }, status: 201 });
  const [emailItem] = await inbox(email);
  const message = await fetch(`${mailpit}/api/v1/message/${emailItem.ID}`).then((response) => response.json());
  const token = message.Text.match(/#token=([\w-]{43})/)?.[1];
  assert.ok(token);
  await request("/auth/verify-email", { body: { token } });
  return { id: data.id, email, password };
}

async function signIn(account) {
  return (await request("/auth/login", {
    body: { email: account.email, password: account.password, remember: false },
  })).cookie;
}

async function upload(cookie, bytes, fileName) {
  const { data } = await request("/me/instructor-application/sample-upload", {
    cookie, body: { contentType: "video/webm" }, status: 201,
  });
  const form = new FormData();
  for (const [name, value] of Object.entries(data.fields)) form.append(name, value);
  form.append("file", new Blob([bytes], { type: "video/webm" }), fileName);
  const response = await fetch(data.url, { method: "POST", body: form, ...(web && { headers: { Origin: web } }) });
  assert.ok(response.ok, await response.text());
  if (web) assert.ok([web, "*"].includes(response.headers.get("access-control-allow-origin")));
  return data.id;
}

test("recebe a amostra privada, aplica decisão concorrente e atualiza o perfil", {
  skip: database ? false : "Defina EDUFLOW_TEST_DATABASE_URL para um banco de teste isolado.",
}, async () => {
  const admin = await register();
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const result = await db.query("UPDATE users SET role = 'ADMIN' WHERE id = $1 AND email = $2 AND email_verified_at IS NOT NULL", [admin.id, admin.email]);
    assert.equal(result.rowCount, 1);
  } finally {
    await db.end();
  }
  const adminCookie = await signIn(admin);
  const approved = await register();
  const rejected = await register();
  const studentCookie = await signIn(approved);
  const rejectedCookie = await signIn(rejected);
  const own = "/me/instructor-application";
  const reviews = "/admin/instructor-applications";
  assert.equal((await request(own, { cookie: studentCookie })).data, null);
  await request(reviews, { cookie: studentCookie, status: 403 });
  await request(reviews, { status: 401 });

  const bytes = await readFile(new URL("./fixtures/sample.webm", import.meta.url));
  const validId = await upload(studentCookie, bytes, "amostra.webm");
  const invalidId = await upload(studentCookie, Buffer.from("isto não é um vídeo"), "invalido.webm");
  const body = {
    area: "TI", boards: ["FCC", "Cebraspe"], experience: "Dou aulas de programação e preparo candidatos de tecnologia para concursos.",
    link: "example.com/portfolio", terms: true, sampleFile: "amostra.webm", sampleId: validId,
  };
  await request(own, { cookie: rejectedCookie, body, status: 422 });
  await request(own, { cookie: studentCookie, body: { ...body, sampleId: invalidId }, status: 422 });
  const { data: application } = await request(own, { cookie: studentCookie, body, status: 201 });
  assert.equal(application.sample.seconds, 1);
  assert.equal(application.sample.url, undefined);
  assert.deepEqual(application.boards, body.boards);
  assert.equal((await request(own, { cookie: studentCookie })).data.status, "REVIEW");
  await request(own, { cookie: studentCookie, body, status: 409 });

  const { data: review } = await request(`${reviews}/${application.id}`, { cookie: adminCookie });
  const unsigned = new URL(review.sample.url);
  unsigned.search = "";
  assert.equal((await fetch(unsigned)).status, 403);
  const video = await fetch(review.sample.url, { headers: { Range: "bytes=0-15" } });
  assert.equal(video.status, 206);
  assert.deepEqual(Buffer.from(await video.arrayBuffer()), bytes.subarray(0, 16));
  await request(`${reviews}/${application.id}/approve`, { cookie: adminCookie, body: { criteria: [true, false, true, true] }, status: 400 });
  const approval = () => fetch(`${api}${reviews}/${application.id}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: adminCookie },
    body: JSON.stringify({ criteria: [true, true, true, true] }),
  });
  const decisions = await Promise.all([approval(), approval()]);
  assert.deepEqual(decisions.map(({ status }) => status).sort(), [200, 409]);
  assert.equal((await decisions.find((response) => response.ok).json()).data.emailSent, true);
  assert.equal((await request("/auth/me", { cookie: studentCookie })).data.role, "INSTRUCTOR");
  assert.equal((await request(own, { cookie: studentCookie })).data.status, "APPROVED");
  assert.ok((await inbox(approved.email)).some((message) => message.Subject === "Solicitação de instrutor aprovada"));
  assert.deepEqual((await request("/me/notifications", { cookie: studentCookie })).data.items.map(({ kind }) => kind), ["INSTRUCTOR_APPROVED"]);
  if (web) {
    const status = await fetch(`${web}/quero-ser-instrutor/status`, { headers: { cookie: studentCookie } });
    assert.equal(status.status, 200);
    assert.match(await status.text(), /Sua solicitação foi aprovada/);
    const panel = await fetch(`${web}/admin/solicitacoes?status=aprovadas`, { headers: { cookie: adminCookie } });
    assert.equal(panel.status, 200);
    assert.ok((await panel.text()).includes(approved.email));
  }

  const secondId = await upload(rejectedCookie, bytes, "amostra.webm");
  const { data: second } = await request(own, { cookie: rejectedCookie, body: { ...body, sampleId: secondId }, status: 201 });
  const reason = "A demonstração precisa incluir uma explicação didática.";
  await request(`${reviews}/${second.id}/reject`, { cookie: adminCookie, body: { reason: "curto" }, status: 400 });
  const { data: result } = await request(`${reviews}/${second.id}/reject`, { cookie: adminCookie, body: { reason } });
  assert.equal(result.emailSent, true);
  assert.equal(result.application.reason, reason);
  const notice = (await request("/me/notifications", { cookie: rejectedCookie })).data.items[0];
  assert.equal(notice.kind, "INSTRUCTOR_REJECTED");
  assert.ok(notice.message.includes(reason));
  assert.equal(Date.parse(result.application.retryAt) - Date.parse(result.application.decidedAt), 30 * 86_400_000);
  assert.equal((await request("/auth/me", { cookie: rejectedCookie })).data.role, "STUDENT");
  await request(`${own}/sample-upload`, { cookie: rejectedCookie, body: { contentType: "video/webm" }, status: 409 });
});
