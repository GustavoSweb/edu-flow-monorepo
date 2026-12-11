import { PracticeResultSchema, RUN_LIMIT_MS, type PracticeExercise, type PracticeResult } from "@eduflow/contracts";

const runtimeFiles = ["pyodide.js", "pyodide.asm.js", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];
const frameSource = `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<script>
window.addEventListener("message", function receive(event) {
  if (event.source !== parent || !event.ports[0]) return;
  window.removeEventListener("message", receive);
  const port = event.ports[0];
  const { worker, files, code, tests } = event.data;
  const url = URL.createObjectURL(new Blob([worker], { type: "text/javascript" }));
  const sandbox = new Worker(url);
  sandbox.onmessage = ({ data }) => port.postMessage(data);
  sandbox.onerror = () => port.postMessage({ type: "error" });
  port.onmessage = () => sandbox.terminate();
  sandbox.postMessage({ files, code, tests }, Object.values(files));
  URL.revokeObjectURL(url);
});
</script>`;

async function runtime() {
  const fetchBytes = async (path: string) => {
    const response = await fetch(path, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error("Não foi possível carregar o Python.");
    return response.arrayBuffer();
  };
  const [worker, files] = await Promise.all([
    fetchBytes("/practice-worker.js"),
    Promise.all(runtimeFiles.map(async (name) => [name, await fetchBytes(`/practice-runtime/${name}`)] as const)),
  ]);
  return { worker, files: Object.fromEntries(files) };
}

let cachedRuntime: ReturnType<typeof runtime> | undefined;
export function preloadSandbox() {
  cachedRuntime ??= runtime().catch((error: unknown) => {
    cachedRuntime = undefined;
    throw error;
  });
  return cachedRuntime;
}

export async function executePython(code: string, tests: PracticeExercise["tests"], signal?: AbortSignal): Promise<PracticeResult> {
  const assets = await preloadSandbox();
  signal?.throwIfAborted();
  const frame = document.createElement("iframe");
  frame.sandbox.add("allow-scripts");
  frame.hidden = true;
  frame.title = "Sandbox Python";
  frame.srcdoc = frameSource;
  const channel = new MessageChannel();
  return new Promise<PracticeResult>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const dispose = () => {
      clearTimeout(timer);
      channel.port1.postMessage("stop");
      channel.port1.close();
      frame.remove();
      signal?.removeEventListener("abort", abort);
    };
    const failure = () => {
      dispose();
      reject(new Error("Não foi possível iniciar ou concluir a execução do Python."));
    };
    const abort = () => {
      dispose();
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", abort, { once: true });
    timer = setTimeout(failure, 15_000);
    channel.port1.onmessage = ({ data }) => {
      if (data?.type === "ready") {
        clearTimeout(timer);
        timer = setTimeout(() => {
          dispose();
          resolve({ status: "TIMEOUT", stdout: "", stderr: "A execução excedeu o limite de 5 segundos.",
            testsPassed: 0, testsTotal: tests.length, durationMs: RUN_LIMIT_MS });
        }, RUN_LIMIT_MS);
      } else if (data?.type === "result") {
        const result = PracticeResultSchema.safeParse(data.result);
        if (!result.success || result.data.testsTotal !== tests.length) return failure();
        dispose();
        resolve(result.data);
      } else {
        failure();
      }
    };
    frame.onload = () => frame.contentWindow?.postMessage({ ...assets, code, tests }, "*", [channel.port2]);
    frame.onerror = failure;
    document.body.append(frame);
  });
}
