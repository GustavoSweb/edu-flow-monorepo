import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { JwtService } from "@nestjs/jwt";
import pg from "pg";
import { verifyEmail } from "./support/notifications.mjs";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const database = process.env.EDUFLOW_TEST_DATABASE_URL;
const jwtSecret = process.env.EDUFLOW_TEST_JWT_SECRET;
const web = process.env.EDUFLOW_TEST_WEB;

async function user(db) {
  const id = randomUUID();
  const email = `notifications-${id}@example.test`;
  const sid = randomUUID();
  await db.query("INSERT INTO users(id,name,email,password_hash,role,terms_accepted_at,email_verified_at) VALUES ($1,'Central de teste',$2,'fixture','STUDENT',NOW(),NOW())",
    [id, email]);
  await db.query("INSERT INTO sessions(id,user_id,refresh_hash,remember,expires_at) VALUES ($1,$2,$3,false,(NOW() AT TIME ZONE 'UTC')+INTERVAL '1 hour')",
    [sid, id, randomUUID()]);
  const jwt = await new JwtService({ secret: jwtSecret }).signAsync({ sid, role: "STUDENT" },
    { subject: id, issuer: "eduflow-api", audience: "eduflow-web", expiresIn: 3600 });
  return { id, email, cookie: `ef_session=${jwt}` };
}

async function waitFor(read, condition) {
  for (let i = 0; i < 65; i++) {
    const result = await read();
    if (condition(result)) return result;
    await delay(150);
  }
  assert.fail("A fila de notificações não atingiu o estado esperado.");
}

test("isola a caixa de notificações por usuário e retoma e-mails pendentes", {
  skip: database && jwtSecret ? false : "Configure o banco e o JWT de teste.",
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const owner = await user(db);
    const outsider = await user(db);
    const pending = randomUUID();
    const path = "/me/notifications";
    const call = async (suffix = "", cookie = owner.cookie, method = "GET", status = 200) => {
      const response = await fetch(api + path + suffix, { method, headers: cookie ? { cookie } : {} });
      const raw = await response.text();
      assert.equal(response.status, status, `${method} ${suffix}: ${raw.slice(0, 300)}`);
      return JSON.parse(raw).data;
    };
    await call("", null, "GET", 401);
    await db.query(`INSERT INTO notifications(id,user_id,event_key,kind,title,message,href)
      SELECT gen_random_uuid(),$1::uuid,$1::uuid::text || ':' || x,'CERTIFICATE_ISSUED','Notificação de teste',
        'Conteúdo privado da caixa de entrada.','/certificados' FROM generate_series(1,22) x`, [owner.id]);
    const initial = await call();
    assert.equal(initial.items.length, 20);
    assert.equal(initial.unread, 22);
    const older = await call(`?cursor=${initial.nextCursor}`);
    assert.equal(older.items.length, 2);
    assert.equal(older.nextCursor, null);
    assert.equal(new Set([...initial.items, ...older.items].map(({ id }) => id)).size, 22);
    assert.equal((await call("", outsider.cookie)).items.length, 0);
    await call(`?cursor=${initial.nextCursor}`, outsider.cookie, "GET", 404);
    await call(`/${initial.items[0].id}/read`, outsider.cookie, "PATCH", 404);
    const mark = `/${initial.items[0].id}/read`;
    assert.equal((await call(mark, owner.cookie, "PATCH")).unread, 21);
    assert.equal((await call(mark, owner.cookie, "PATCH")).unread, 21);
    assert.equal((await call("/unread")).unread, 21);
    if (web) {
      const page = await fetch(web + "/notificacoes", { headers: { cookie: owner.cookie } });
      assert.equal(page.status, 200);
      assert.ok((await page.text()).includes("Marcar todas como lidas"));
      const browserModule = process.env.EDUFLOW_TEST_PLAYWRIGHT;
      const executablePath = process.env.EDUFLOW_TEST_BROWSER;
      if (browserModule && executablePath) {
        const { chromium } = await import(browserModule);
        const browser = await chromium.launch({ executablePath, headless: true });
        try {
          const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
          await context.addCookies([{ name: "ef_session", value: owner.cookie.slice("ef_session=".length), url: web }]);
          const page = await context.newPage();
          await page.goto(web + "/notificacoes");
          await page.getByRole("link", { name: "Notificações, 21 não lidas" }).waitFor();
          await page.getByRole("button", { name: "Marcar todas como lidas" }).click();
          await page.getByRole("link", { name: "Notificações", exact: true }).waitFor();
          assert.equal((await call("/unread")).unread, 0);
        } finally {
          await browser.close();
        }
      }
    }
    assert.equal((await call("/read-all", owner.cookie, "PATCH")).unread, 0);

    if (process.env.EDUFLOW_TEST_MAILPIT) {
      await db.query("UPDATE users SET email=$2 WHERE id=$1", [owner.id, `invalid-${owner.id}`]);
      await db.query(`INSERT INTO notifications(id,user_id,event_key,kind,title,message,href,mail_subject,next_attempt_at)
        VALUES ($1::uuid,$2::uuid,$1::uuid::text,'CERTIFICATE_ISSUED','Certificado emitido','Aviso de teste.','/certificados','Teste de nova tentativa',NOW())`,
      [pending, owner.id]);
      const delivery = async () => (await db.query("SELECT attempts,sent_at,next_attempt_at FROM notifications WHERE id=$1", [pending])).rows[0];
      const failed = await waitFor(delivery, (row) => row.attempts === 1);
      assert.equal(failed.sent_at, null);
      assert.ok(failed.next_attempt_at > new Date());
      await db.query("UPDATE users SET email=$2 WHERE id=$1", [owner.id, owner.email]);
      await db.query("UPDATE notifications SET next_attempt_at=NOW() WHERE id=$1", [pending]);
      const sent = await waitFor(delivery, (row) => row.sent_at);
      assert.equal(sent.attempts, 2);
      assert.equal(sent.next_attempt_at, null);
      await verifyEmail(owner.email, "Teste de nova tentativa");
    }
  } finally {
    await db.end();
  }
});
