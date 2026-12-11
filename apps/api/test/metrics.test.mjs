import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { JwtService } from "@nestjs/jwt";
import pg from "pg";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const database = process.env.EDUFLOW_TEST_DATABASE_URL;
const jwtSecret = process.env.EDUFLOW_TEST_JWT_SECRET;
const web = process.env.EDUFLOW_TEST_WEB;

async function user(db, role) {
  const id = randomUUID();
  const sid = randomUUID();
  await db.query("INSERT INTO users(id,name,email,password_hash,role,terms_accepted_at,email_verified_at) VALUES ($1,'Métricas de teste',$2,'fixture',$3,NOW(),NOW())",
    [id, `metrics-${id}@example.test`, role]);
  await db.query("INSERT INTO sessions(id,user_id,refresh_hash,remember,expires_at) VALUES ($1,$2,$3,false,(NOW() AT TIME ZONE 'UTC') + INTERVAL '1 hour')",
    [sid, id, randomUUID()]);
  const jwt = await new JwtService({ secret: jwtSecret }).signAsync({ sid, role },
    { subject: id, issuer: "eduflow-api", audience: "eduflow-web", expiresIn: 3600 });
  return { id, cookie: `ef_session=${jwt}` };
}

async function course(db, owner, title) {
  const id = randomUUID();
  const moduleId = randomUUID();
  const lessons = [randomUUID(), randomUUID()];
  await db.query(`INSERT INTO courses(id,owner_id,slug,title,subtitle,description,audience,area,exam_board,hours,price_cents,status,updated_at)
    VALUES ($1,$2,$3,$4,'Métricas','Curso de teste para métricas','Alunos','TI','FCC',2,10000,'PUBLISHED',NOW())`,
  [id, owner.id, `metricas-${id}`, title]);
  await db.query("INSERT INTO modules(id,course_id,title,position) VALUES ($1,$2,'Módulo',0)", [moduleId, id]);
  await db.query("INSERT INTO lessons(id,module_id,title,position,kind,content) VALUES ($1,$3,'Aula 1',0,'TEXT','Texto'),($2,$3,'Aula 2',1,'TEXT','Texto')",
    [...lessons, moduleId]);
  return { id, owner, title, lessons };
}

async function order(db, buyer, course, { status, cents, days = 1, done = 0, revoked = false }) {
  const orderId = randomUUID();
  const method = status === "FREE" ? "FREE" : "CARD";
  const confirmed = status === "PENDING" || status === "CANCELED" ? null : new Date(Date.now() - days * 86_400_000);
  await db.query(`INSERT INTO orders
    (id,buyer_id,course_id,instructor_id,course_title,original_cents,discount_cents,total_cents,method,status,idempotency_key,request_fingerprint,confirmed_at)
    VALUES ($1,$2,$3,$4,$5,$6,0,$6,$7,$8,$9,'fixture',$10)`,
  [orderId, buyer.id, course.id, course.owner.id, course.title, cents, method, status, randomUUID(), confirmed]);
  if (confirmed) {
    const enrollment = randomUUID();
    await db.query(`INSERT INTO enrollments(id,user_id,course_id,order_id,enrolled_at,access_until,revoked_at)
      VALUES ($1,$2,$3,$4,$5,$5::timestamptz + INTERVAL '1 year',$6)`,
    [enrollment, buyer.id, course.id, orderId, confirmed, revoked ? new Date() : null]);
    for (const lessonId of course.lessons.slice(0, done)) {
      await db.query("INSERT INTO lesson_progress(enrollment_id,lesson_id,completed_at) VALUES ($1,$2,$3)", [enrollment, lessonId, confirmed]);
    }
  }
  if (status === "REFUNDED") await db.query(`INSERT INTO refunds(id,order_id,status,automatic,progress,resolved_at)
    VALUES ($1,$2,'COMPLETED',false,100,NOW()-INTERVAL '10 seconds')`, [randomUUID(), orderId]);
}

async function read(path, cookie, expected = 200) {
  const response = await fetch(api + path, { headers: cookie ? { cookie } : {} });
  const text = await response.text();
  assert.equal(response.status, expected, `${path}: ${text.slice(0, 500)}`);
  return JSON.parse(text).data;
}

test("consolida vendas, estornos e progresso por período com isolamento por instrutor", {
  skip: database && jwtSecret ? false : "Configure o banco e o JWT de teste.",
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const admin = await user(db, "ADMIN");
    const owner = await user(db, "INSTRUCTOR");
    const outsider = await user(db, "INSTRUCTOR");
    const student = await user(db, "STUDENT");
    const own = await course(db, owner, "Curso de métricas próprio");
    const foreign = await course(db, outsider, "Curso privado de outro instrutor");
    const empty = await course(db, owner, "Curso sem movimentação");
    await order(db, student, own, { status: "PAID", cents: 10_000, done: 2 });
    await order(db, student, own, { status: "REFUND_REQUESTED", cents: 5000, done: 1 });
    await order(db, student, own, { status: "REFUNDED", cents: 4000, done: 2, revoked: true });
    await order(db, student, own, { status: "REFUNDED", cents: 2000, days: 65, done: 1, revoked: true });
    await order(db, student, own, { status: "PAID", cents: 8000, days: 65, done: 2 });
    await order(db, student, own, { status: "FREE", cents: 0 });
    await order(db, student, own, { status: "PENDING", cents: 7000 });
    await order(db, student, own, { status: "CANCELED", cents: 6000 });
    await order(db, student, foreign, { status: "PAID", cents: 23_000, done: 2 });
    const instructor = "/instructor/metrics";
    const platform = "/admin/metrics";
    await read(instructor, undefined, 401);
    await read(instructor, student.cookie, 403);
    await read(platform, owner.cookie, 403);
    await read(`${instructor}?period=bad`, owner.cookie, 400);
    await read(`${instructor}?courseId=${foreign.id}`, owner.cookie, 404);
    const result = await read(`${instructor}?period=7d`, owner.cookie);
    assert.deepEqual(new Set(result.courses.map(({ id }) => id)), new Set([own.id, empty.id]));
    assert.equal(result.timeline.length, 7);
    assert.equal(result.timeline.reduce((sum, row) => sum + row.revenueCents, 0), 13_000);
    assert.deepEqual(result.totals, {
      sales: 3, grossCents: 19_000, refundedCents: 6000, revenueCents: 13_000,
      enrollments: 3, started: 2, completed: 1, averageProgress: 50, completionRate: 33.3,
    });
    assert.equal(result.recentSales.length, 3);
    assert.ok(result.recentSales.every((sale) => sale.course === own.title));
    const adminView = await read(`${platform}?period=7d&courseId=${own.id}`, admin.cookie);
    assert.deepEqual(adminView.totals, result.totals);
    assert.deepEqual(adminView.byArea, [{ area: "TI", ...result.totals }]);
    assert.ok(adminView.courses.some(({ id }) => id === foreign.id));
    const sixMonths = await read(`${instructor}?period=6m&courseId=${own.id}`, owner.cookie);
    assert.equal(sixMonths.timeline.length, 6);
    assert.deepEqual([sixMonths.totals.sales, sixMonths.totals.revenueCents, sixMonths.totals.completionRate], [5, 23_000, 50]);
    const noData = await read(`${instructor}?courseId=${empty.id}`, owner.cookie);
    assert.equal(noData.totals.sales, 0);
    assert.equal(noData.totals.averageProgress, null);
    assert.equal(noData.totals.completionRate, null);
    if (web) {
      for (const [path, cookie, match] of [
        ["/admin", admin.cookie, /Vendas confirmadas/],
        [`/admin/metricas?periodo=7d&curso=${own.id}`, admin.cookie, /130,00/],
        ["/instrutor", owner.cookie, /Vendas recentes/],
        [`/instrutor/resultados?periodo=7d&curso=${own.id}`, owner.cookie, /33,3%/],
      ]) {
        const response = await fetch(web + path, { headers: { cookie }, redirect: "manual" });
        assert.equal(response.status, 200, path);
        assert.ok(match.test(await response.text()), `Indicador ${match} ausente em ${path}`);
      }
    }
  } finally {
    await db.end();
  }
});
