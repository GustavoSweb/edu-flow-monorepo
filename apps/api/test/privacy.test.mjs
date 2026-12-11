import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { JwtService } from "@nestjs/jwt";
import { hash } from "@node-rs/argon2";
import pg from "pg";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const database = process.env.EDUFLOW_TEST_DATABASE_URL;
const secret = process.env.EDUFLOW_TEST_JWT_SECRET;
const web = process.env.EDUFLOW_TEST_WEB;
const password = "Senha-do-titular-de-teste-42";

async function account(db, role, passwordHash) {
  const id = randomUUID();
  const sid = randomUUID();
  const email = `privacidade-${id}@example.test`;
  await db.query("INSERT INTO users(id,email,name,role,password_hash,terms_accepted_at,email_verified_at) VALUES ($1,$2,'Titular de teste',$3,$4,NOW(),NOW())",
    [id, email, role, passwordHash]);
  const refreshHash = randomUUID();
  await db.query("INSERT INTO sessions(id,user_id,refresh_hash,remember,expires_at) VALUES ($1,$2,$3,false,(NOW() AT TIME ZONE 'UTC')+INTERVAL '1 hour')",
    [sid, id, refreshHash]);
  const token = await new JwtService({ secret }).signAsync({ sid, role }, { subject: id, issuer: "eduflow-api", audience: "eduflow-web", expiresIn: 3600 });
  return { id, email, cookie: `ef_session=${token}`, refreshHash, passwordHash };
}

test("exporta somente dados do titular e registra, cancela e acompanha pedidos de exclusão", {
  skip: !database || !secret,
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const encrypted = await hash(password);
    const owner = await account(db, "STUDENT", encrypted);
    const other = await account(db, "STUDENT", encrypted);
    const admin = await account(db, "ADMIN", encrypted);
    const call = (path, user, method = "GET", body) => fetch(api + path, {
      method, headers: { ...(user && { cookie: user.cookie }), ...(body && { "Content-Type": "application/json" }) },
      body: body && JSON.stringify(body),
    });
    async function data(path, user, status = 200, method = "GET", body) {
      const response = await call(path, user, method, body);
      const raw = await response.text();
      assert.equal(response.status, status, `${method} ${path}: ${raw.slice(0, 300)}`);
      return JSON.parse(raw).data;
    }
    await db.query(`INSERT INTO notifications(id,user_id,event_key,kind,title,message,href)
      VALUES (gen_random_uuid(),$1,$2,'ENROLLMENT_GRANTED','Aviso do titular','Dados do titular','/meus-cursos'),
        (gen_random_uuid(),$3,$4,'ENROLLMENT_GRANTED','Aviso externo sigiloso','Dados de outra conta','/meus-cursos')`,
    [owner.id, randomUUID(), other.id, randomUUID()]);
    await data("/me/data-export", null, 401);
    const response = await call(`/me/data-export?userId=${other.id}`, owner);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-disposition"), /attachment.*eduflow-dados-pessoais\.json/i);
    assert.match(response.headers.get("cache-control"), /no-store/i);
    const raw = await response.text();
    const exported = JSON.parse(raw).data;
    assert.equal(exported.email, owner.email);
    assert.deepEqual(exported.notifications.map(({ title }) => title), ["Aviso do titular"]);
    for (const forbidden of [owner.refreshHash, owner.passwordHash, other.email, other.id, "Aviso externo sigiloso", "passwordHash", "refreshHash"]) {
      assert.equal(raw.includes(forbidden), false);
    }
    await data("/me", owner, 400, "DELETE", { password, confirm: false });
    await data("/me", owner, 403, "DELETE", { password: "errada", confirm: true });
    const request = () => data("/me", owner, 202, "DELETE", { password, confirm: true });
    const [first, retry] = await Promise.all([request(), request()]);
    assert.equal(first.id, retry.id);
    assert.equal(first.status, "REQUESTED");
    assert.equal(await data("/me/deletion-request", other), null);
    const cancel = `/me/deletion-request/${first.id}/cancel`;
    await data(cancel, other, 404, "PATCH");
    assert.equal((await data(cancel, owner, 200, "PATCH")).status, "CANCELED");
    const second = await request();
    assert.notEqual(second.id, first.id);
    await data("/admin/privacy", owner, 403);
    assert.ok((await data("/admin/privacy", admin)).some(({ id }) => id === second.id));
    const review = `/admin/privacy/${second.id}`;
    await data(review, admin, 409, "PATCH", { action: "DENY", note: "Resposta ao titular de teste." });
    assert.equal((await data(review, admin, 200, "PATCH", { action: "REVIEW" })).status, "IN_REVIEW");
    await data(`/me/deletion-request/${second.id}/cancel`, owner, 409, "PATCH");
    await data(review, admin, 400, "PATCH", { action: "COMPLETE", handled: false, note: "Resposta ao titular de teste." });
    const note = "A equipe registrou a decisão do atendimento de teste.";
    assert.equal((await data(review, admin, 200, "PATCH", { action: "DENY", note })).status, "DENIED");
    assert.equal((await data("/me/deletion-request", owner)).note, note);
    await data("/auth/me", owner);
    if (web) {
      for (const [path, account, expected] of [
        ["/minha-conta/privacidade", owner, "Baixar meus dados"],
        ["/admin/privacidade?status=DENIED", admin, second.id],
      ]) {
        const page = await fetch(web + path, { headers: { cookie: account.cookie } });
        assert.equal(page.status, 200, path);
        assert.ok((await page.text()).includes(expected), path);
      }
    }
    const successor = await account(db, "INSTRUCTOR", encrypted);
    const courseId = randomUUID();
    const orderId = randomUUID();
    const enrollmentId = randomUUID();
    await db.query(`INSERT INTO courses(id,owner_id,slug,title,subtitle,description,audience,area,exam_board,hours,price_cents,status,updated_at)
      VALUES ($1,$2,$3,'Curso que deve ser preservado','Teste','Descrição','Alunos','TI','FCC',2,10000,'PUBLISHED',NOW())`,
    [courseId, owner.id, `privacidade-${courseId}`]);
    const intent = `pi_fixture_${randomUUID().replaceAll("-", "")}`;
    await db.query(`INSERT INTO orders(id,buyer_id,course_id,course_title,original_cents,discount_cents,total_cents,method,status,idempotency_key,request_fingerprint,confirmed_at,stripe_intent_id)
      VALUES ($1,$2,$3,'Curso que deve ser preservado',10000,0,10000,'CARD','PAID',$4,'fixture',NOW(),$5)`,
    [orderId, owner.id, courseId, randomUUID(), intent]);
    await db.query(`INSERT INTO enrollments(id,user_id,course_id,order_id,enrolled_at,access_until)
      VALUES ($1,$2,$3,$4,NOW(),NOW()+INTERVAL '1 year')`, [enrollmentId, owner.id, courseId, orderId]);
    const code = randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase();
    const pdfKey = `certificates/${enrollmentId}/${code}.pdf`;
    const sampleKey = `instructor-samples/pending/${owner.id}/${randomUUID()}`;
    await db.query(`INSERT INTO certificates(id,enrollment_id,code,pdf_key,student,course,instructor,hours,modules,completed_at,issued_at)
      VALUES (gen_random_uuid(),$1,$2,$3,'Titular de teste','Curso de teste','Instrutor',2,1,NOW(),NOW())`, [enrollmentId, code, pdfKey]);
    const bucket = process.env.EDUFLOW_TEST_ERASURE_BUCKET ?? "eduflow-private";
    const endpoint = process.env.EDUFLOW_TEST_ERASURE_STORAGE;
    const storage = endpoint && new S3Client({ endpoint, region: "us-east-1", forcePathStyle: true,
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } });
    if (storage) for (const Key of [pdfKey, sampleKey]) {
      await storage.send(new PutObjectCommand({ Bucket: bucket, Key, Body: "Arquivo privado da conta de teste" }));
    }
    const third = await request();
    const approve = `/admin/privacy/${third.id}`;
    await data(approve, admin, 200, "PATCH", { action: "REVIEW" });
    await data(approve, admin, 409, "PATCH", { action: "APPROVE", confirm: true });
    await data(approve, admin, 200, "PATCH", { action: "APPROVE", confirm: true, successorId: successor.id });
    const tasks = (await data("/admin/privacy/retention", admin)).filter(({ requestId }) => requestId === third.id);
    const backup = tasks.find(({ target }) => target === "BACKUP");
    const smtp = tasks.find(({ target }) => target === "SMTP");
    const stripe = tasks.find(({ target }) => target === "STRIPE");
    assert.ok(Date.parse(backup.dueAt) - Date.parse(smtp.dueAt) === 7 * 86400_000);
    assert.deepEqual(smtp.references, [owner.email]);
    assert.deepEqual(stripe.references, [intent]);
    const taskPath = (task) => `/admin/privacy/retention/${task.id}`;
    const discarded = { outcome: "DISCARDED", evidence: "provider-case-123" };
    await data(taskPath(backup), admin, 409, "PATCH", discarded);
    assert.deepEqual((await data(taskPath(smtp), admin, 200, "PATCH", discarded)).references, []);
    const conserved = await data(taskPath(stripe), admin, 200, "PATCH", {
      outcome: "REQUIRED_RETENTION", evidence: "stripe-case-456",
      reviewAt: new Date(Date.now() + 86400_000).toISOString(),
    });
    assert.equal(conserved.outcome, "REQUIRED_RETENTION");
    await data(taskPath(stripe), admin, 409, "PATCH", discarded);
    await data("/auth/me", owner, 401);
    await data("/me/data-export", owner, 401);
    await data(`/admin/users/${owner.id}/activate`, admin, 404, "PATCH");
    const retained = (await db.query(`SELECT u.name,u.email,u.erased_at,e.revoked_at,c.owner_id,o.status,
      (SELECT count(*)::int FROM certificates WHERE enrollment_id=e.id) AS certificates,
      (SELECT count(*)::int FROM notifications WHERE user_id=u.id) AS notifications
      FROM users u JOIN enrollments e ON e.user_id=u.id JOIN orders o ON o.id=e.order_id
      JOIN courses c ON c.id=o.course_id WHERE o.id=$1`, [orderId])).rows[0];
    assert.equal(retained.name, "Conta excluída");
    assert.notEqual(retained.email, owner.email);
    assert.ok(retained.erased_at && retained.revoked_at);
    assert.deepEqual([retained.status, retained.owner_id, retained.certificates, retained.notifications], ["PAID", successor.id, 0, 0]);
    if (storage) {
      await db.query("UPDATE privacy_requests SET next_erasure_at=NOW() WHERE id=$1", [third.id]);
      let final;
      for (let i = 0; i < 50; i++) {
        final = (await db.query("SELECT status,user_id,storage_keys FROM privacy_requests WHERE id=$1", [third.id])).rows[0];
        if (final.status === "COMPLETED") break;
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      assert.deepEqual(final, { status: "COMPLETED", user_id: null, storage_keys: [] });
      for (const Key of [pdfKey, sampleKey]) {
        await assert.rejects(storage.send(new HeadObjectCommand({ Bucket: bucket, Key })), (error) => error.$metadata?.httpStatusCode === 404);
      }
      storage.destroy();
    }
  } finally {
    await db.end();
  }
});
