import { createServer } from "node:http";
import { performance } from "node:perf_hooks";

const users = 50;
const maxP95Ms = Number(process.env.EDUFLOW_CATALOG_P95_MS ?? 1500);
const catalog = "/cursos";
const filtered = "/cursos?area=TI&ordem=menor-preco";

if (!Number.isFinite(maxP95Ms) || maxP95Ms <= 0) {
  throw new Error("EDUFLOW_CATALOG_P95_MS deve ser um número positivo.");
}

async function visit(origin, path) {
  const start = performance.now();
  try {
    const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(15_000) });
    const html = await response.text();
    const valid = response.status === 200 && html.includes("Cursos para concursos")
      && (path === catalog || html.includes('value="menor-preco" selected=""'));
    return { path, ms: performance.now() - start, status: response.status, valid };
  } catch {
    return { path, ms: performance.now() - start, status: "erro de conexão", valid: false };
  }
}

function summarize(results) {
  const ms = results.map((result) => result.ms).sort((a, b) => a - b);
  return {
    requests: results.length,
    errors: results.filter(({ valid }) => !valid).length,
    meanMs: Math.round(ms.reduce((total, value) => total + value, 0) / ms.length),
    p95Ms: Math.round(ms[Math.ceil(ms.length * 0.95) - 1]),
    maxMs: Math.round(ms.at(-1)),
  };
}

async function run(origin) {
  const warm = await visit(origin, catalog);
  const single = [await visit(origin, catalog), await visit(origin, filtered)];
  if (!warm.valid || single.some(({ valid }) => !valid)) {
    throw new Error(`O catálogo não respondeu ao aquecimento: ${JSON.stringify([warm, ...single])}`);
  }

  const journeys = await Promise.all(Array.from({ length: users }, async (_, index) => {
    const paths = index % 2 === 0 ? [catalog, filtered] : [filtered, catalog];
    return [await visit(origin, paths[0]), await visit(origin, paths[1])];
  }));
  const results = journeys.flat();
  const total = summarize(results);
  console.log(JSON.stringify({
    users, maxP95Ms, single: summarize(single), total,
    catalog: summarize(results.filter(({ path }) => path === catalog)),
    filtered: summarize(results.filter(({ path }) => path === filtered)),
    failures: results.filter(({ valid }) => !valid).map(({ path, status }) => ({ path, status })),
  }, null, 2));
  if (total.errors || total.p95Ms > maxP95Ms) process.exitCode = 1;
}

const origin = process.env.EDUFLOW_CATALOG_ORIGIN;
if (origin) {
  await run(origin);
} else {
  if (process.env.NEXT_PUBLIC_USE_MOCKS !== "false") throw new Error("Configure NEXT_PUBLIC_USE_MOCKS=false.");
  process.env.NODE_ENV = "production";
  const { default: next } = await import("next");
  const app = next({ dev: false, hostname: "127.0.0.1" });
  const server = createServer(app.getRequestHandler());
  try {
    await app.prepare();
    await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    if (server.listening) {
      await new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      });
    }
    await app.close();
  }
}
