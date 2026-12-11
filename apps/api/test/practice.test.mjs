import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, unlink, writeFile, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { JwtService } from "@nestjs/jwt";
import pg from "pg";

const api = process.env.EDUFLOW_TEST_API ?? "http://localhost:3333/api/v1";
const database = process.env.EDUFLOW_TEST_DATABASE_URL;
const secret = process.env.EDUFLOW_TEST_JWT_SECRET;
const web = process.env.EDUFLOW_TEST_WEB;
const browserModule = process.env.EDUFLOW_TEST_PLAYWRIGHT;
const executablePath = process.env.EDUFLOW_TEST_BROWSER;

async function user(db, role) {
  const id = randomUUID();
  const sid = randomUUID();
  await db.query("INSERT INTO users(id,email,name,password_hash,role,terms_accepted_at,email_verified_at) VALUES ($1,$2,'Prática de teste','fixture',$3,NOW(),NOW())",
    [id, `practice-${id}@example.test`, role]);
  await db.query("INSERT INTO sessions(id,user_id,refresh_hash,remember,expires_at) VALUES ($1,$2,$3,false,(NOW() AT TIME ZONE 'UTC') + INTERVAL '1 hour')",
    [sid, id, randomUUID()]);
  const token = await new JwtService({ secret }).signAsync({ sid, role }, { subject: id, issuer: "eduflow-api", audience: "eduflow-web", expiresIn: 3600 });
  return { id, token, cookie: `ef_session=${token}` };
}

async function request(path, { cookie, body, method = body ? "POST" : "GET", status = 200 } = {}) {
  const response = await fetch(api + path, {
    method, headers: { ...(cookie && { cookie }), ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 500)}`);
  return JSON.parse(text).data;
}

async function enroll(db, courseId, studentId) {
  const orderId = randomUUID();
  await db.query(`INSERT INTO orders
    (id,buyer_id,course_id,course_title,original_cents,discount_cents,total_cents,method,status,idempotency_key,request_fingerprint,confirmed_at)
    VALUES ($1,$2,$3,'Aprendendo Python',0,0,0,'FREE','FREE',$4,'fixture',NOW())`,
  [orderId, studentId, courseId, randomUUID()]);
  await db.query(`INSERT INTO enrollments (id,user_id,course_id,order_id,enrolled_at,access_until)
    VALUES ($1,$2,$3,$4,NOW(),NOW()+INTERVAL '1 year')`, [randomUUID(), studentId, courseId, orderId]);
}

test("publica a aula Python e registra somente as submissões do aluno matriculado", {
  skip: database && secret ? false : "Configure o banco e o JWT de teste.",
}, async () => {
  const db = new pg.Client({ connectionString: database });
  await db.connect();
  try {
    const owner = await user(db, "INSTRUCTOR");
    const student = await user(db, "STUDENT");
    const outsider = await user(db, "STUDENT");
    const reviewer = await user(db, "ADMIN");
    const courseId = randomUUID();
    const moduleId = randomUUID();
    const lessonId = randomUUID();
    const slug = `python-${courseId}`;
    await db.query("INSERT INTO courses(id,owner_id,slug,title,subtitle,description,audience,area,exam_board,hours,price_cents,status,updated_at) VALUES ($1,$2,$3,'Aprendendo Python','Curso teste','Descrição do curso de teste','Estudantes','TI','FCC',2,0,'DRAFT',NOW())",
      [courseId, owner.id, slug]);
    await db.query("INSERT INTO modules(id,course_id,title,position) VALUES ($1,$2,'Python',0)", [moduleId, courseId]);
    await db.query("INSERT INTO lessons(id,module_id,title,position) VALUES ($1,$2,'Prática inicial',0)", [lessonId, moduleId]);
    const definition = { starter: "palavra = input()\nprint(palavra.upper())", tests: [
      { name: "Palavra simples", stdin: "python\n", expectedOutput: "PYTHON" },
      { name: "Preserva acentos", stdin: "questão\n", expectedOutput: "QUESTÃO" },
    ] };
    const authorPath = `/instructor/courses/${courseId}/lessons/${lessonId}`;
    const draft = await request(`/instructor/courses/${courseId}/draft`, { cookie: owner.cookie });
    const body = { revision: draft.revision, kind: "CODE", title: "Prática de Python", description: "Escreva a palavra em maiúsculas.",
      content: "", freePreview: false, allowDownload: false, practice: definition };
    await request(authorPath, { cookie: owner.cookie, method: "PUT", body: { ...body, practice: undefined }, status: 400 });
    const updated = await request(authorPath, { cookie: owner.cookie, method: "PUT", body });
    const saved = await request(authorPath, { cookie: owner.cookie });
    assert.deepEqual(saved.practice, definition);
    const review = await request(`/instructor/courses/${courseId}/submit`, {
      cookie: owner.cookie, method: "PUT", body: { revision: updated.revision },
    });
    await request(`/admin/courses/${courseId}/review`, {
      cookie: reviewer.cookie, body: { revision: review.revision, decision: "approve", comment: "", criteria: Array(5).fill(true) },
    });
    assert.equal((await request(`/courses/${slug}`)).hasCodePractice, true);
    const lesson = `/me/enrollments/${slug}/lessons/${lessonId}`;
    const path = lesson + "/submissions";
    await request(path, { status: 401 });
    await request(path, { cookie: student.cookie, status: 404 });
    await enroll(db, courseId, student.id);
    assert.deepEqual((await request(lesson, { cookie: student.cookie })).practice, definition);
    assert.deepEqual(await request(path, { cookie: student.cookie }), []);
    const result = { status: "PASSED", testsPassed: 2, testsTotal: 2, stdout: "PYTHON\nQUESTÃO\n", stderr: "", durationMs: 30 };
    const submission = { id: randomUUID(), code: definition.starter, result };
    await request(path, { cookie: outsider.cookie, body: submission, status: 404 });
    await request(path, { cookie: student.cookie, body: { ...submission, result: { ...result, testsPassed: 1 } }, status: 400 });
    await request(path, { cookie: student.cookie, body: { ...submission, result: { ...result, testsPassed: 1, testsTotal: 1 } }, status: 409 });
    const submitted = await request(path, { cookie: student.cookie, body: submission, status: 201 });
    assert.equal(submitted.id, submission.id);
    assert.deepEqual((await request(path, { cookie: student.cookie, body: submission, status: 201 })), submitted);
    await enroll(db, courseId, outsider.id);
    assert.deepEqual(await request(path, { cookie: outsider.cookie }), []);
    await request(path, { cookie: outsider.cookie, body: submission, status: 409 });

    if (web && browserModule && executablePath) {
      const { chromium } = await import(browserModule);
      const browser = await chromium.launch({ executablePath, headless: true });
      const folder = await mkdtemp(join(tmpdir(), "eduflow-sandbox-"));
      const serverFile = join(folder, "server-only.txt");
      await writeFile(serverFile, "server fixture");
      try {
        const context = await browser.newContext();
        await context.addCookies([{ name: "ef_session", value: student.token, url: web }]);
        const page = await context.newPage();
        const errors = [];
        page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
        page.on("pageerror", (error) => errors.push(error.message));
        const lessonUrl = web + `/meus-cursos/${slug}/aula/${lessonId}`;
        try {
          assert.equal((await page.goto(lessonUrl)).status(), 200);
          await page.locator(".monaco-editor .view-line span[class*='mtk']").first().waitFor();
          const execute = page.getByRole("button", { name: "Executar", exact: true });
          await execute.click();
          await page.getByText("PYTHON\nQUESTÃO", { exact: false }).waitFor({ timeout: 25_000 });
          await page.getByRole("button", { name: "Restaurar código" }).nth(1).waitFor();
          const replace = async (code) => {
            await page.locator(".monaco-editor .view-lines").click();
            await page.keyboard.press("Control+a");
            await page.keyboard.insertText(code);
            await execute.click();
          };
          await replace("print('saída incorreta')");
          await page.getByText(/Há testes com saída diferente da esperada · 0 de 2/).waitFor();
          await execute.waitFor();
          await replace("from js import fetch");
          await page.getByText(/ImportError: cannot import name 'fetch'/).waitFor();
          await execute.waitFor();
          await replace(`open(${JSON.stringify(serverFile)})`);
          await page.getByText(/FileNotFoundError/).waitFor();
          await execute.waitFor();
          await replace("while True: pass");
          await page.getByText("A execução excedeu o limite de 5 segundos.").waitFor({ timeout: 20_000 });
          await execute.waitFor();
          await page.reload();
          await page.getByText(/Tempo de execução excedido/).waitFor();
        } catch (error) {
          throw new Error(`${error.message}\nConsole: ${errors.join("\n")}`, { cause: error });
        }
      } finally {
        await browser.close();
        await unlink(serverFile);
        await rmdir(folder);
      }
    }
    await db.query("UPDATE enrollments SET revoked_at=NOW() WHERE user_id=$1 AND course_id=$2", [student.id, courseId]);
    await request(path, { cookie: student.cookie, status: 404 });
  } finally {
    await db.end();
  }
});
