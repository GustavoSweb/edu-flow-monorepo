import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { JwtService } from "@nestjs/jwt";
import { hash } from "@node-rs/argon2";
import pg from "pg";
import Stripe from "stripe";
import { verifyEmail } from "./support/notifications.mjs";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const webhook = process.env.EDUFLOW_TEST_WEBHOOK_API ?? api;
const database = process.env.EDUFLOW_TEST_DATABASE_URL;
const secret = process.env.EDUFLOW_TEST_JWT_SECRET;
const stripeSecret = process.env.EDUFLOW_TEST_STRIPE_FIXTURE_WEBHOOK_SECRET;
const web = process.env.EDUFLOW_TEST_WEB;
const password = "Senha-exclusiva-do-teste-97";
const stripe = new Stripe("sk_test_eduflow_fixture");

async function account(db, role, passwordHash = "fixture") {
  const id = randomUUID();
  const email = `gestao-${id}@example.test`;
  await db.query(`INSERT INTO users (id,name,email,role,password_hash,terms_accepted_at,email_verified_at)
    VALUES ($1,'Pessoa da gestão',$2,$3,$4,NOW(),NOW())`, [id, email, role, passwordHash]);
  return { id, email, cookie: await createSession(db, id, role) };
}

async function createSession(db, id, role) {
  const sid = randomUUID();
  const refresh = randomUUID();
  await db.query(`INSERT INTO sessions (id,user_id,refresh_hash,remember,expires_at)
    VALUES ($1,$2,$3,false,(NOW() AT TIME ZONE 'UTC') + INTERVAL '1 hour')`,
  [sid, id, createHash("sha256").update(refresh).digest("hex")]);
  const jwt = await new JwtService({ secret }).signAsync({ sid, role }, { subject: id, issuer: "eduflow-api", audience: "eduflow-web", expiresIn: 3600 });
  return `ef_session=${jwt}; ef_refresh=${refresh}`;
}

async function request(path, { cookie, method = "GET", body, status = 200 } = {}) {
  const response = await fetch(api + path, {
    method, headers: { ...(cookie && { cookie }), ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  const raw = await response.text();
  assert.equal(response.status, status, `${method} ${path}: ${raw.slice(0, 350)}`);
  const result = JSON.parse(raw);
  return { ...result, cookie: response.headers.getSetCookie().map((entry) => entry.split(";", 1)[0]).join("; ") };
}

async function waitFor(load, condition) {
  for (let attempt = 0; attempt < 65; attempt++) {
    const state = await load();
    if (condition(state)) return state;
    await delay(150);
  }
  assert.fail("A atualização administrativa não foi concluída.");
}

test("filtra contas e impede que uma sessão bloqueada ou com perfil alterado continue ativa", {
  skip: !database || !secret,
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const admin = await account(db, "ADMIN");
    const otherAdmin = await account(db, "ADMIN");
    const student = await account(db, "STUDENT", await hash(password));
    const path = `/admin/users/${student.id}`;
    const patch = (target, body, status = 200, cookie = admin.cookie) =>
      request(target, { method: "PATCH", body, status, cookie });
    const login = (status = 200) => request("/auth/login", { method: "POST", status,
      body: { email: student.email, password, remember: false } });
    await request("/admin/users", { status: 401 });
    await request("/admin/users", { cookie: student.cookie, status: 403 });
    await patch(`${path}/role`, { role: "INSTRUCTOR" }, 403, student.cookie);
    await patch(`/admin/users/${admin.id}/role`, { role: "STUDENT" }, 409);
    await patch(`/admin/users/${otherAdmin.id}/block`, {}, 409);
    await patch(`${path}/role`, { role: "OWNER" }, 400);
    const filter = `/admin/users?q=${encodeURIComponent(student.email)}`;
    const listed = (await request(`${filter}&role=STUDENT&status=ACTIVE`, { cookie: admin.cookie })).data;
    assert.equal(listed.total, 1);
    assert.deepEqual(Object.keys(listed.items[0]).sort(), ["blockedAt", "createdAt", "email", "id", "name", "role"]);
    const next = (await request(`${filter}&role=STUDENT&page=2`, { cookie: admin.cookie })).data;
    assert.deepEqual([next.total, next.page, next.items.length], [1, 2, 0]);
    const blocked = (await patch(`${path}/block`, {})).data;
    assert.ok(blocked.blockedAt);
    assert.equal((await patch(`${path}/block`, {})).data.blockedAt, blocked.blockedAt);
    await request("/auth/me", { cookie: student.cookie, status: 401 });
    await request("/auth/refresh", { cookie: student.cookie, method: "POST", status: 401 });
    assert.equal((await login(403)).error.code, "ACCOUNT_BLOCKED");
    assert.equal((await request(`${filter}&status=BLOCKED`, { cookie: admin.cookie })).data.total, 1);
    await patch(`${path}/role`, { role: "INSTRUCTOR" }, 409);
    if (web) {
      const url = web + `/admin/usuarios?q=${encodeURIComponent(student.email)}&status=BLOCKED`;
      const page = await fetch(url, { headers: { cookie: admin.cookie } });
      assert.equal(page.status, 200);
      assert.ok((await page.text()).includes("Reativar"));
      const browserModule = process.env.EDUFLOW_TEST_PLAYWRIGHT;
      const executablePath = process.env.EDUFLOW_TEST_BROWSER;
      if (browserModule && executablePath) {
        const { chromium } = await import(browserModule);
        const browser = await chromium.launch({ executablePath, headless: true });
        try {
          const context = await browser.newContext();
          await context.addCookies([{ name: "ef_session", value: admin.cookie.split(";", 1)[0].slice("ef_session=".length), url: web }]);
          const page = await context.newPage();
          await page.goto(url);
          await page.getByRole("button", { name: "Reativar", exact: true }).click();
          await page.getByText("Nenhum usuário encontrado.").waitFor();
          assert.equal((await request(`${filter}&status=ACTIVE`, { cookie: admin.cookie })).data.total, 1);
        } finally {
          await browser.close();
        }
      }
    }
    await patch(`${path}/activate`, {});
    await request("/auth/me", { cookie: student.cookie, status: 401 });
    const unblocked = await createSession(db, student.id, "STUDENT");
    assert.equal((await request("/auth/me", { cookie: unblocked })).data.role, "STUDENT");
    const promoted = (await patch(`${path}/role`, { role: "INSTRUCTOR" })).data;
    assert.equal(promoted.role, "INSTRUCTOR");
    await request("/auth/me", { cookie: unblocked, status: 401 });
    await request("/auth/refresh", { cookie: unblocked, method: "POST", status: 401 });
    assert.equal((await request(`${filter}&role=INSTRUCTOR`, { cookie: admin.cookie })).data.total, 1);
    assert.equal((await request(`${filter}&role=STUDENT&page=2`, { cookie: admin.cookie })).data.total, 0);
  } finally {
    await db.end();
  }
});

test("filtra pedidos reais, mantém recusas em aberto e reenvia o comprovante", {
  skip: !database || !secret || !stripeSecret,
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const admin = await account(db, "ADMIN");
    const student = await account(db, "STUDENT");
    const instructor = await account(db, "INSTRUCTOR");
    const courseId = randomUUID();
    const orderId = randomUUID();
    const intent = `pi_admin_${orderId.replaceAll("-", "")}`;
    const slug = `gestao-${courseId}`;
    const title = `Curso de gestão ${courseId}`;
    await db.query(`INSERT INTO courses (id,owner_id,slug,title,subtitle,description,audience,area,exam_board,hours,price_cents,status,updated_at)
      VALUES ($1,$2,$3,$4,'Teste','Curso de teste administrativo','Alunos','TI','FCC',2,9900,'PUBLISHED',NOW())`, [courseId, instructor.id, slug, title]);
    await db.query(`INSERT INTO orders(id,buyer_id,course_id,instructor_id,course_title,original_cents,discount_cents,total_cents,method,status,idempotency_key,request_fingerprint,created_at,expires_at,stripe_intent_id)
      VALUES ($1,$2,$3,$4,$5,9900,0,9900,'CARD','PENDING',$6,'fixture','2026-01-11T02:30:00Z',NOW()+INTERVAL '1 hour',$7)`,
    [orderId, student.id, courseId, instructor.id, title, randomUUID(), intent]);
    const path = `/admin/orders/${orderId}`;
    const detail = async () => (await request(path, { cookie: admin.cookie })).data;
    const notify = async (type, status) => {
      const payload = JSON.stringify({ id: `evt_${randomUUID()}`, object: "event", type, livemode: false, created: Math.floor(Date.now() / 1000),
        data: { object: { id: intent, object: "payment_intent", status, currency: "brl", amount: 9900, amount_received: status === "succeeded" ? 9900 : 0,
          metadata: { orderId } } } });
      const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: stripeSecret });
      const response = await fetch(webhook + "/webhooks/stripe", { method: "POST", body: payload,
        headers: { "Content-Type": "application/json", "Stripe-Signature": signature } });
      assert.equal(response.status, 200);
    };
    await request(path, { cookie: student.cookie, status: 403 });
    await request("/admin/orders?from=2026-01-11&to=2026-01-10", { cookie: admin.cookie, status: 400 });
    await request(`${path}/receipt`, { method: "POST", cookie: admin.cookie, status: 409 });
    await notify("payment_intent.payment_failed", "requires_payment_method");
    await waitFor(detail, ({ status }) => status === "DECLINED");
    assert.equal((await request(`/orders/${orderId}`, { cookie: student.cookie })).data.status, "PENDING");
    const search = `/admin/orders?q=${encodeURIComponent(student.email)}&method=CARD&status=DECLINED`;
    const found = (await request(search + "&from=2026-01-10&to=2026-01-10", { cookie: admin.cookie })).data;
    assert.deepEqual(found.items.map(({ id }) => id), [orderId]);
    assert.equal((await request(search + "&from=2026-01-11", { cookie: admin.cookie })).data.total, 0);
    if (web) {
      const list = await fetch(web + "/admin/pedidos?q=" + orderId + "&status=DECLINED", { headers: { cookie: admin.cookie } });
      assert.equal(list.status, 200);
      assert.ok((await list.text()).includes(title));
      const page = await fetch(web + "/admin/pedidos/" + orderId, { headers: { cookie: admin.cookie } });
      assert.equal(page.status, 200);
      assert.ok((await page.text()).includes("Tentativa de pagamento recusada"));
    }
    await notify("payment_intent.succeeded", "succeeded");
    const confirmed = await waitFor(detail, ({ receipt }) => receipt?.sentAt);
    assert.equal(confirmed.status, "PAID");
    assert.equal(confirmed.totalCents, 9900);
    assert.ok(confirmed.enrollment.enrolledAt);
    assert.ok(confirmed.paymentFailedAt);
    assert.equal(confirmed.stripeIntentId, intent);
    assert.equal("clientSecret" in confirmed, false);
    await request(`${path}/receipt`, { method: "POST", cookie: student.cookie, status: 403 });
    await request(`${path}/receipt`, { method: "POST", cookie: admin.cookie, status: 202 });
    await verifyEmail(student.email, "EduFlow | Recibo de compra", 2);
    const inbox = (await request("/me/notifications", { cookie: student.cookie })).data;
    assert.equal(inbox.items.filter(({ kind }) => kind === "PURCHASE_CONFIRMED").length, 1);
  } finally {
    await db.end();
  }
});
