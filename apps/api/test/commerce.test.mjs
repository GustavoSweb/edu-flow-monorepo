import assert from "node:assert/strict";
import { verifyEmail } from "./support/notifications.mjs";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { JwtService } from "@nestjs/jwt";
import pg from "pg";
import Stripe from "stripe";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const webhookApi = process.env.EDUFLOW_TEST_WEBHOOK_API ?? api;
const database = process.env.EDUFLOW_TEST_DATABASE_URL;
const jwtSecret = process.env.EDUFLOW_TEST_JWT_SECRET;
const webhookSecret = process.env.EDUFLOW_TEST_STRIPE_FIXTURE_WEBHOOK_SECRET;
const web = process.env.EDUFLOW_TEST_WEB;
const stripe = new Stripe("sk_test_eduflow_fixture");

async function request(path, { cookie, key, body, method = body === undefined ? "GET" : "POST", status = 200 } = {}) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      ...(cookie && { cookie }), ...(key && { "Idempotency-Key": key }),
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  assert.equal(response.status, status, `${method} ${path}: ${raw.slice(0, 500)}`);
  const envelope = JSON.parse(raw);
  return envelope.data;
}

async function setup(db, prices) {
  const jwt = new JwtService({ secret: jwtSecret });
  const seedUser = async (role) => {
    const id = randomUUID();
    const sid = randomUUID();
    await db.query(
      "INSERT INTO users (id, name, email, password_hash, role, terms_accepted_at, email_verified_at) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())",
      [id, "Pessoa de Teste", `checkout-${id}@example.test`, "fixture-session-only", role],
    );
    await db.query(
      "INSERT INTO sessions (id,user_id,refresh_hash,remember,expires_at) VALUES ($1,$2,$3,false,(NOW() AT TIME ZONE 'UTC') + INTERVAL '1 hour')",
      [sid, id, randomUUID()],
    );
    const access = await jwt.signAsync({ sid, role }, { subject: id, issuer: "eduflow-api", audience: "eduflow-web", expiresIn: 3600 });
    return { id, cookie: `ef_session=${access}` };
  };
  const instructor = await seedUser("INSTRUCTOR");
  const buyer = await seedUser("STUDENT");
  const outsider = await seedUser("STUDENT");
  const admin = await seedUser("ADMIN");
  const courses = [];
  for (const price of prices) {
    const id = randomUUID();
    const slug = `curso-fixture-${id}`;
    const moduleId = randomUUID();
    const lessonId = randomUUID();
    await db.query(
      "INSERT INTO courses (id,owner_id,slug,title,subtitle,description,audience,area,exam_board,hours,price_cents,status,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,'TI','FCC',4,$8,'PUBLISHED',NOW())",
      [id, instructor.id, slug, "Curso de checkout", "Curso de teste", "Descrição de teste para este curso.", "Candidatos", price],
    );
    await db.query("INSERT INTO modules (id,course_id,title,position) VALUES ($1,$2,'Introdução',0)", [moduleId, id]);
    await db.query("INSERT INTO lessons (id,module_id,title,position,kind,content) VALUES ($1,$2,'Aula de teste',0,'TEXT','Conteúdo exclusivo')", [lessonId, moduleId]);
    courses.push({ id, slug, lessonId, moduleId });
  }
  return { instructor, buyer, outsider, admin, courses };
}

async function signedEvent(order, intentId, { id = `evt_fixture_${randomUUID()}`, amount = order.totalCents, signature } = {}) {
  const payload = JSON.stringify({
    id, object: "event", type: "payment_intent.succeeded", livemode: false,
    data: { object: {
      id: intentId, object: "payment_intent", status: "succeeded", amount_received: amount, currency: "brl",
      metadata: { orderId: order.id },
    } },
  });
  const header = signature ?? stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
  return fetch(`${webhookApi}/webhooks/stripe`, {
    method: "POST", headers: { "Content-Type": "application/json", "Stripe-Signature": header }, body: payload,
  });
}

async function waitForOrder(order, cookie, expected) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const current = await request(`/orders/${order.id}`, { cookie });
    if (current.status === expected) return current;
    await delay(125);
  }
  assert.fail(`O pedido não atingiu o estado ${expected}`);
}

test("oferece assinatura mensal, renova somente pela fatura paga e preserva o acesso ao cancelar", {
  skip: !database || !jwtSecret || !webhookSecret || !process.env.EDUFLOW_TEST_STRIPE_FIXTURE_URL,
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const { buyer, outsider, instructor, courses: [course] } = await setup(db, [15000]);
    const ownerPath = `/instructor/courses/${course.id}`;
    const draft = await request(`${ownerPath}/draft`, { cookie: instructor.cookie });
    const priced = await request(`${ownerPath}/price`, {
      cookie: instructor.cookie, method: "PUT", body: { revision: draft.revision, priceCents: 15000, monthlyPriceCents: 3000, installments: 1 },
    });
    assert.equal(priced.monthlyPriceCents, 3000);
    await db.query("UPDATE courses SET status='PUBLISHED' WHERE id=$1", [course.id]);
    const enroll = `/me/enrollments/${course.slug}`;
    const start = () => request("/subscriptions", { cookie: buyer.cookie, status: 201, body: { slug: course.slug } });
    const [a, b] = await Promise.all([start(), start()]);
    assert.equal(a.url, b.url);
    const sessionId = a.url.split("/").at(-1);
    const list = () => request("/subscriptions", { cookie: buyer.cookie });
    const [pending] = await list();
    assert.equal(pending.status, "PENDING");
    assert.equal(pending.monthlyCents, 3000);
    const cancel = `/subscriptions/${pending.id}/cancel`;
    await request(cancel, { cookie: outsider.cookie, method: "POST", status: 404 });
    await request(enroll, { cookie: buyer.cookie, status: 404 });
    await request("/orders", { cookie: buyer.cookie, key: randomUUID(), status: 409, body: { slug: course.slug, method: "CARD" } });
    const emit = async (type, object) => {
      const payload = JSON.stringify({ id: `evt_fixture_${randomUUID()}`, type, livemode: false, data: { object } });
      const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
      const result = await fetch(`${webhookApi}/webhooks/stripe`, {
        method: "POST", headers: { "Content-Type": "application/json", "Stripe-Signature": signature }, body: payload,
      });
      assert.equal(result.status, 200);
    };
    const now = Math.floor(Date.now() / 1000);
    const day = 86400;
    async function pay(start, end) {
      const response = await fetch(`${process.env.EDUFLOW_TEST_STRIPE_FIXTURE_URL}/fixtures/subscriptions/${sessionId}/pay`, {
        method: "POST", body: new URLSearchParams({ start: String(start), end: String(end) }),
      });
      assert.equal(response.status, 200);
      return response.json();
    }
    async function until(check) {
      for (let attempt = 0; attempt < 40; attempt++) {
        if (await check()) return;
        await delay(125);
      }
      assert.fail("A cobrança da assinatura não foi conciliada.");
    }
    const first = await pay(now - 2, now + day);
    await emit("invoice.paid", first.invoice);
    await until(async () => (await list())[0].status === "ACTIVE");
    const before = await request(enroll, { cookie: buyer.cookie });
    assert.equal(before.accessUntil, new Date((now + day) * 1000).toISOString());
    await request(`${enroll}/lessons/${course.lessonId}/complete`, { cookie: buyer.cookie, method: "POST" });
    const renewed = await pay(now, now + 31 * day);
    await emit("invoice.paid", renewed.invoice);
    await emit("invoice.paid", renewed.invoice);
    await until(async () => (await list())[0].paidThrough === new Date((now + 31 * day) * 1000).toISOString());
    const after = await request(enroll, { cookie: buyer.cookie });
    assert.notEqual(after.enrollmentId, before.enrollmentId);
    assert.equal(after.modules[0].lessons[0].completed, true);
    const { rows: [counts] } = await db.query(`SELECT count(DISTINCT o.id)::int AS orders, count(p.id)::int AS payouts
      FROM orders o JOIN payouts p ON p.order_id=o.id WHERE o.subscription_id=$1`, [pending.id]);
    assert.deepEqual(counts, { orders: 2, payouts: 2 });
    const metrics = await request(`/instructor/metrics?courseId=${course.id}`, { cookie: instructor.cookie });
    assert.deepEqual([metrics.totals.sales, metrics.totals.enrollments, metrics.totals.completed], [2, 1, 1]);
    assert.equal((await request(cancel, { cookie: buyer.cookie, method: "POST" })).status, "ENDING");
    await emit("customer.subscription.deleted", renewed.subscription);
    await until(async () => (await list())[0].status === "ENDED");
    assert.equal((await request(enroll, { cookie: buyer.cookie })).accessUntil, after.accessUntil);
  } finally {
    await db.end();
  }
});

test("reserva o cupom uma só vez e libera a matrícula gratuita sem Stripe", {
  skip: database && jwtSecret ? false : "Configure o banco isolado e o segredo JWT de teste.",
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const { instructor, buyer, outsider, courses: [course] } = await setup(db, [15_000]);
    const coupons = `/instructor/courses/${course.id}/coupons`;
    await request(coupons, { cookie: outsider.cookie, status: 403 });
    await request(coupons, { cookie: instructor.cookie, body: { code: "GRATIS", percent: 100, maxUses: 1 }, status: 201 });
    const quote = await request("/cart/coupon", { cookie: buyer.cookie, body: { slug: course.slug, coupon: "gratis" } });
    assert.equal(quote.discountCents, 15_000);
    assert.equal(quote.totalCents, 0);
    const key = randomUUID();
    const body = { slug: course.slug, method: "FREE", coupon: "GRATIS" };
    const first = await Promise.all(Array.from({ length: 2 }, () => request("/orders", { cookie: buyer.cookie, key, body, status: 201 })));
    assert.equal(first[0].order.id, first[1].order.id);
    assert.equal(first[0].order.status, "FREE");
    assert.equal(first[0].clientSecret, null);
    await request("/orders", { cookie: buyer.cookie, key, body: { ...body, method: "PIX" }, status: 409 });
    await request("/orders", { cookie: outsider.cookie, key: randomUUID(), body, status: 422 });
    await request(`/orders/${first[0].order.id}`, { cookie: outsider.cookie, status: 404 });
    const lessonPath = `/me/enrollments/${course.slug}/lessons/${course.lessonId}`;
    assert.equal((await request(lessonPath, { cookie: buyer.cookie })).content, "Conteúdo exclusivo");
    await request(lessonPath, { cookie: outsider.cookie, status: 404 });
    if (web) {
      const link = `${web}/checkout/${course.slug}/confirmado?pedido=${first[0].order.id}&valor=1`;
      const response = await fetch(link, { headers: { cookie: buyer.cookie } });
      assert.equal(response.status, 200);
      assert.match(await response.text(), /Matrícula confirmada/);
      const myCourses = await fetch(`${web}/meus-cursos`, { headers: { cookie: buyer.cookie } });
      assert.equal(myCourses.status, 200);
      assert.match(await myCourses.text(), /Curso de checkout/);
    }
    await db.query("UPDATE enrollments SET access_until = NOW() - INTERVAL '1 second' WHERE order_id = $1", [first[0].order.id]);
    await request(lessonPath, { cookie: buyer.cookie, status: 404 });
  } finally {
    await db.end();
  }
});

test("confirma Pix e cartão pelo webhook assinado e devolve o uso do cupom ao expirar", {
  skip: database && jwtSecret && webhookSecret ? false : "Configure a API com o servidor Stripe de teste local e Redis.",
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const { instructor, buyer, courses: [pix, card, abandoned] } = await setup(db, [12_000, 9_000, 8_000]);
    for (const [course, method] of [[pix, "PIX"], [card, "CARD"]]) {
      const body = { slug: course.slug, method };
      const key = randomUUID();
      const first = await request("/orders", { cookie: buyer.cookie, key, body, status: 201 });
      const again = await request("/orders", { cookie: buyer.cookie, key, body, status: 201 });
      assert.equal(first.order.id, again.order.id);
      assert.equal(first.clientSecret, again.clientSecret);
      assert.equal(first.order.status, "PENDING");
      await request(`/me/enrollments/${course.slug}`, { cookie: buyer.cookie, status: 404 });
      const intentId = first.clientSecret.split("_secret_")[0];
      assert.equal((await signedEvent(first.order, intentId, { signature: "bad" })).status, 400);
      assert.equal((await signedEvent(first.order, intentId, { amount: 1 })).status, 200);
      assert.equal((await request(`/orders/${first.order.id}`, { cookie: buyer.cookie })).status, "PENDING");
      const event = { id: `evt_fixture_${randomUUID()}` };
      for (const response of await Promise.all([
        signedEvent(first.order, intentId, event), signedEvent(first.order, intentId, event), signedEvent(first.order, intentId),
      ])) assert.equal(response.status, 200);
      const paid = await waitForOrder(first.order, buyer.cookie, "PAID");
      assert.ok(paid.accessUntil);
      assert.equal((await request(`/me/enrollments/${course.slug}`, { cookie: buyer.cookie })).title, "Curso de checkout");
      assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM enrollments WHERE order_id = $1", [first.order.id])).rows[0].n, 1);
    }
    const notices = await request("/me/notifications", { cookie: buyer.cookie });
    assert.equal(notices.items.filter(({ kind }) => kind === "PURCHASE_CONFIRMED").length, 2);
    await verifyEmail(`checkout-${buyer.id}@example.test`, "EduFlow | Recibo de compra", 2);

    const couponPath = `/instructor/courses/${abandoned.id}/coupons`;
    await request(couponPath, { cookie: instructor.cookie, body: { code: "VOLTA", percent: 10, maxUses: 1 }, status: 201 });
    const { order } = await request("/orders", {
      cookie: buyer.cookie, key: randomUUID(), body: { slug: abandoned.slug, coupon: "VOLTA", method: "PIX" }, status: 201,
    });
    assert.equal((await request(couponPath, { cookie: instructor.cookie }))[0].used, 1);
    await db.query("UPDATE orders SET expires_at = NOW() - INTERVAL '1 second' WHERE id = $1", [order.id]);
    const resumed = await request(`/orders/${order.id}/payment`, { cookie: buyer.cookie, method: "POST" });
    assert.equal(resumed.order.status, "CANCELED");
    assert.equal((await request(couponPath, { cookie: instructor.cookie }))[0].used, 0);
  } finally {
    await db.end();
  }
});

test("estorna Pix e cartão, revoga acesso e certificado e concilia repasses D+8 no Connect", {
  skip: database && jwtSecret && webhookSecret && process.env.EDUFLOW_TEST_STRIPE_FIXTURE_URL
    ? false : "Configure a API e o servidor Stripe de teste local.",
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  const fixture = process.env.EDUFLOW_TEST_STRIPE_FIXTURE_URL;
  async function waitFor(read, predicate) {
    for (let attempt = 0; attempt < 90; attempt++) {
      const state = await read();
      if (predicate(state)) return state;
      await delay(175);
    }
    assert.fail("A operação financeira não atingiu o estado esperado.");
  }
  try {
    const { instructor, buyer, outsider, admin, courses: [pix, card, reviewed] } = await setup(db, [12_000, 10_000, 9_000]);
    const payoutFor = async (id) => (await request("/me/payouts", { cookie: instructor.cookie })).find(({ orderId }) => orderId === id);
    const refundFor = (id) => request('/orders/' + id + '/refund', { cookie: buyer.cookie });
    const openRefund = (id, cookie = buyer.cookie) => request('/orders/' + id + '/refund', { cookie, body: {}, status: cookie === buyer.cookie ? 202 : 404 });
    const courseUrl = (course) => '/me/enrollments/' + course.slug;
    const paidOrder = async (course, method) => {
      const checkout = await request("/orders", {
        cookie: buyer.cookie, key: randomUUID(), body: { slug: course.slug, method }, status: 201,
      });
      const intentId = checkout.clientSecret.split("_secret_")[0];
      assert.equal((await fetch(fixture + '/v1/payment_intents/' + intentId, { method: "POST" })).status, 200);
      assert.equal((await signedEvent(checkout.order, intentId)).status, 200);
      return waitForOrder(checkout.order, buyer.cookie, "PAID");
    };
    const accountId = 'acct_' + randomUUID().replaceAll("-", "");
    const link = '/admin/connect-accounts/' + instructor.id;
    await request(link, { method: "PUT", cookie: instructor.cookie, body: { accountId }, status: 403 });
    await request(link, { method: "PUT", cookie: admin.cookie, body: { accountId } });
    await request("/me/payouts", { cookie: outsider.cookie, status: 403 });
    assert.deepEqual(await request("/me/payouts", { cookie: instructor.cookie }), []);

    const pixOrder = await paidOrder(pix, "PIX");
    const scheduled = await payoutFor(pixOrder.id);
    assert.equal(scheduled.status, "SCHEDULED");
    const confirmation = (await db.query("SELECT confirmed_at FROM orders WHERE id=$1", [pixOrder.id])).rows[0].confirmed_at;
    assert.equal(Date.parse(scheduled.scheduledFor) - Number(confirmation), 8 * 86_400_000);
    await openRefund(pixOrder.id, outsider.cookie);
    const [automatic, duplicate] = await Promise.all([openRefund(pixOrder.id), openRefund(pixOrder.id)]);
    assert.equal(automatic.id, duplicate.id);
    assert.equal(automatic.automatic, true);
    const pending = await waitFor(() => refundFor(pixOrder.id), ({ status }) => status === "PROCESSING");
    await request(courseUrl(pix), { cookie: buyer.cookie });
    if (web) {
      const page = await fetch(web + '/pedidos/' + pixOrder.id + '/reembolso/confirmado', { headers: { cookie: buyer.cookie } });
      assert.equal(page.status, 200);
      assert.match(await page.text(), /Estorno em processamento/);
    }
    const stripeId = (await db.query("SELECT stripe_refund_id FROM refunds WHERE id=$1", [pending.id])).rows[0].stripe_refund_id;
    const stripeRefund = await (await fetch(fixture + '/v1/refunds/' + stripeId, { method: "POST", body: "status=succeeded" })).json();
    const payload = JSON.stringify({ id: 'evt_' + randomUUID(), object: "event", type: "refund.updated", livemode: false, data: { object: stripeRefund } });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
    const notify = (header) => fetch(webhookApi + "/webhooks/stripe", {
      method: "POST", body: payload, headers: { "Content-Type": "application/json", "Stripe-Signature": header },
    });
    assert.equal((await notify("invalid")).status, 400);
    assert.deepEqual((await Promise.all([notify(signature), notify(signature)])).map(({ status }) => status), [200, 200]);
    await waitFor(() => refundFor(pixOrder.id), ({ status }) => status === "COMPLETED");
    await request(courseUrl(pix), { cookie: buyer.cookie, status: 404 });
    assert.equal((await payoutFor(pixOrder.id)).status, "CANCELED");
    await waitFor(async () => (await db.query("SELECT notified_at FROM refunds WHERE id=$1", [pending.id])).rows[0].notified_at, Boolean);
    const inbox = await request("/me/notifications", { cookie: buyer.cookie });
    assert.equal(inbox.items.filter(({ kind }) => kind === "REFUND_CONFIRMED").length, 1);
    assert.equal(inbox.items.filter(({ kind }) => kind === "REFUND_REQUESTED").length, 1);
    await verifyEmail(`checkout-${buyer.id}@example.test`, "EduFlow | Reembolso confirmado");

    const cardOrder = await paidOrder(card, "CARD");
    const complete = () => request(courseUrl(card) + '/lessons/' + card.lessonId + '/complete', { cookie: buyer.cookie, body: {} });
    assert.equal((await complete()).percent, 100);
    const certificate = await waitFor(async () => (await request("/me/certificates", { cookie: buyer.cookie }))
      .find((item) => item.slug === card.slug && item.status === "ISSUED")?.certificate, Boolean);
    await request('/certificates/' + certificate.code);
    await db.query("UPDATE orders SET confirmed_at=NOW()-INTERVAL '9 days' WHERE id=$1", [cardOrder.id]);
    await db.query("UPDATE payouts SET scheduled_for=NOW()-INTERVAL '1 day', next_attempt_at=NOW() WHERE order_id=$1", [cardOrder.id]);
    const sent = await waitFor(() => payoutFor(cardOrder.id), (payout) => payout?.status === "TRANSFERRED");
    assert.deepEqual([sent.grossCents, sent.platformFeeCents, sent.gatewayFeeCents, sent.netCents], [10_000, 2000, 123, 7877]);
    assert.equal((await (await fetch(fixture + '/v1/transfers?transfer_group=eduflow_' + cardOrder.id)).json()).data.length, 1);
    const manual = await openRefund(cardOrder.id);
    assert.deepEqual([manual.status, manual.automatic, manual.progress], ["REQUESTED", false, 100]);
    const approvePath = '/admin/refunds/' + manual.id + '/approve';
    await request(approvePath, { cookie: buyer.cookie, body: {}, status: 403 });
    await request(approvePath, { cookie: admin.cookie, body: {} });
    await waitFor(() => refundFor(cardOrder.id), ({ status }) => status === "COMPLETED");
    await waitFor(() => payoutFor(cardOrder.id), ({ status }) => status === "REVERSED");
    await request(courseUrl(card), { cookie: buyer.cookie, status: 404 });
    await request('/certificates/' + certificate.code, { status: 404 });
    await request('/me/certificates/' + certificate.code + '/pdf', { cookie: buyer.cookie, status: 404 });
    await paidOrder(card, "CARD");
    assert.equal((await request(courseUrl(card), { cookie: buyer.cookie })).progress.percent, 100);
    const replacement = await waitFor(async () => (await request("/me/certificates", { cookie: buyer.cookie }))
      .find((item) => item.slug === card.slug && item.status === "ISSUED")?.certificate, Boolean);
    assert.notEqual(replacement.code, certificate.code);

    const reviewOrder = await paidOrder(reviewed, "CARD");
    const enrollment = await request(courseUrl(reviewed), { cookie: buyer.cookie });
    for (let index = 0; index < 10; index++) {
      const id = index === 0 ? reviewed.lessonId : randomUUID();
      if (index > 0) await db.query("INSERT INTO lessons (id,module_id,title,position,kind,content) VALUES ($1,$2,'Aula',$3,'TEXT','Material')", [id, reviewed.moduleId, index]);
      if (index < 3) await db.query("INSERT INTO lesson_progress (enrollment_id,lesson_id) VALUES ($1,$2)", [enrollment.enrollmentId, id]);
    }
    const boundary = await openRefund(reviewOrder.id);
    assert.deepEqual([boundary.automatic, boundary.progress, boundary.status], [false, 30, "REQUESTED"]);
    await db.query("UPDATE payouts SET scheduled_for=NOW()-INTERVAL '1 second', next_attempt_at=NOW() WHERE order_id=$1", [reviewOrder.id]);
    await waitFor(() => payoutFor(reviewOrder.id), ({ issue }) => issue === "Aguardando resolução do reembolso.");
    const note = "A solicitação foi analisada pela equipe do EduFlow.";
    await request('/admin/refunds/' + boundary.id + '/reject', { cookie: admin.cookie, body: { note } });
    assert.equal((await refundFor(reviewOrder.id)).note, note);
    await request(courseUrl(reviewed), { cookie: buyer.cookie });
    await waitFor(() => payoutFor(reviewOrder.id), ({ status }) => status === "TRANSFERRED");
    if (web) {
      for (const [path, cookie, match] of [
        ["/admin/reembolsos", admin.cookie, /Reembolso recusado/],
        ["/admin/repasses", admin.cookie, /Contas Stripe Connect/],
        ["/instrutor/resultados", instructor.cookie, /Revertido/],
      ]) {
        const page = await fetch(web + path, { headers: { cookie } });
        assert.equal(page.status, 200, path);
        assert.match(await page.text(), match);
      }
    }
  } finally {
    await db.end();
  }
});
