import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const mailpit = process.env.EDUFLOW_TEST_MAILPIT ?? "http://localhost:8025";
const web = process.env.EDUFLOW_TEST_WEB;

async function request(path, { body, cookie, method = body ? "POST" : "GET" } = {}) {
  const response = await fetch(`${api}/auth/${path}`, {
    method,
    headers: { ...(body && { "Content-Type": "application/json" }), ...(cookie && { cookie }) },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, payload: await response.json(), cookies: response.headers.getSetCookie() };
}

function cookieHeader({ cookies }) {
  return cookies.map((value) => value.split(";")[0]).join("; ");
}

async function confirmationToken(email) {
  const inbox = await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`).then((r) => r.json());
  assert.equal(inbox.messages.length, 1);
  const message = await fetch(`${mailpit}/api/v1/message/${inbox.messages[0].ID}`).then((r) => r.json());
  const token = message.Text.match(/#token=([\w-]{43})/)?.[1];
  assert.ok(token, "O e-mail deve conter o link de confirmação");
  return token;
}

test("confirma e-mail, autentica, gira a sessão uma única vez e revoga no logout", async () => {
  const email = `teste-${randomUUID()}@example.test`;
  const password = "EduFlowTeste42";
  const login = { email, password, remember: true };
  const registration = await request("register", {
    body: { name: "Aluna de Teste", email: email.toUpperCase(), password, acceptTerms: true, role: "ADMIN" },
  });
  assert.equal(registration.status, 201, JSON.stringify(registration.payload));
  assert.equal((await request("login", { body: login })).payload.error?.code, "EMAIL_UNVERIFIED");

  const token = await confirmationToken(email);
  assert.equal((await request("verify-email", { body: { token } })).status, 200);
  assert.equal((await request("verify-email", { body: { token } })).status, 400);
  assert.equal((await request("login", { body: { ...login, password: "SenhaIncorreta42" } })).status, 401);

  const signedIn = await request("login", { body: login });
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.payload.data.role, "STUDENT");
  assert.equal(signedIn.cookies.length, 2);
  assert.ok(signedIn.cookies.every((cookie) => cookie.includes("HttpOnly")));
  assert.equal((await request("me", { cookie: cookieHeader(signedIn) })).payload.data.email, email);
  if (web) {
    const anonymous = await fetch(`${web}/minha-conta`, { redirect: "manual" });
    assert.equal(anonymous.status, 307);
    assert.match(anonymous.headers.get("location"), /\/entrar\?next=/);
    const cookie = cookieHeader(signedIn);
    const account = await fetch(`${web}/minha-conta`, { headers: { cookie } });
    assert.equal(account.status, 200);
    assert.ok((await account.text()).includes(email));
    const denied = await fetch(`${web}/admin`, { headers: { cookie }, redirect: "manual" });
    assert.equal(denied.status, 403);
  }

  const attempts = await Promise.all(Array.from({ length: 2 }, () =>
    request("refresh", { method: "POST", cookie: cookieHeader(signedIn) })));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 401]);
  let valid = attempts.find(({ status }) => status === 200);
  assert.notEqual(cookieHeader(valid), cookieHeader(signedIn));
  if (web) {
    const refresh = valid.cookies.find((cookie) => cookie.startsWith("ef_refresh="))?.split(";")[0];
    const renewed = await fetch(`${web}/minha-conta`, { headers: { cookie: refresh }, redirect: "manual" });
    assert.equal(renewed.status, 200);
    assert.ok((await renewed.text()).includes(email));
    valid = { cookies: renewed.headers.getSetCookie() };
    assert.equal(valid.cookies.length, 2);
  }
  assert.equal((await request("logout", { method: "POST", cookie: cookieHeader(valid) })).status, 200);
  assert.equal((await request("me", { cookie: cookieHeader(valid) })).status, 401);
  assert.equal((await request("refresh", { method: "POST", cookie: cookieHeader(valid) })).status, 401);
});
