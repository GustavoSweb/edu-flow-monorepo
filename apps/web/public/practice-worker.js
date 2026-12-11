/* global loadPyodide, importScripts */
"use strict";

const origin = "https://runtime.invalid/";
const results = self.postMessage.bind(self);
const elapsed = performance.now.bind(performance);
const sourceUrl = (bytes) => URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
const outputLimit = 8000;

async function initialize(files) {
  const bootstrap = sourceUrl(files["pyodide.js"]);
  const engine = sourceUrl(files["pyodide.asm.js"]);
  self.fetch = async (url) => {
    const name = String(url).slice(origin.length);
    if (String(url) !== origin + name || !["pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"].includes(name)) {
      throw new Error("Rede indisponível no sandbox.");
    }
    const type = name.endsWith(".wasm") ? "application/wasm" : name.endsWith(".json") ? "application/json" : "application/zip";
    return new Response(files[name], { headers: { "Content-Type": type } });
  };
  try {
    importScripts(bootstrap, engine);
    return await loadPyodide({ indexURL: origin, jsglobals: Object.create(null) });
  } finally {
    URL.revokeObjectURL(bootstrap);
    URL.revokeObjectURL(engine);
    self.fetch = async () => { throw new Error("Rede indisponível no sandbox."); };
  }
}

const harness = `
import contextlib
import io
import traceback

class Output(io.StringIO):
    def write(self, value):
        super().write(value[:max(0, 8000 - self.tell())])
        return len(value)

out, err = Output(), Output()
with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
    try:
        exec(compile(source, "exercicio.py", "exec"), {"__name__": "__main__"})
    except BaseException as error:
        failed = True
        traceback.print_exception(type(error), error, error.__traceback__.tb_next)
`;

function execute(python, code, tests) {
  const started = elapsed();
  let stdout = "";
  let stderr = "";
  let hasError = false;
  const matches = [];
  const normalize = (text) => text.replace(/\r\n/g, "\n").trimEnd();
  for (const { stdin, expectedOutput } of tests) {
    const scope = python.toPy(new Map([["source", code], ["failed", false]]));
    const sys = python.pyimport("sys");
    const io = python.pyimport("io");
    const input = io.StringIO(stdin);
    const originalInput = sys.stdin;
    try {
      sys.stdin = input;
      python.runPython(harness, { globals: scope });
      const out = scope.get("out");
      const err = scope.get("err");
      try {
        const printed = out.getvalue();
        const failed = scope.get("failed");
        if (printed) stdout = (stdout + printed).slice(0, outputLimit);
        stderr = (stderr + err.getvalue()).slice(0, outputLimit);
        matches.push(!failed && normalize(printed) === normalize(expectedOutput));
        hasError ||= failed;
      } finally {
        out.destroy();
        err.destroy();
      }
    } finally {
      sys.stdin = originalInput;
      input.destroy();
      io.destroy();
      sys.destroy();
      originalInput.destroy();
      scope.destroy();
    }
    if (hasError) break;
  }
  const testsPassed = matches.filter(Boolean).length;
  return {
    status: hasError ? "ERROR" : testsPassed === tests.length ? "PASSED" : "FAILED",
    testsPassed, testsTotal: tests.length, stdout: stdout.replaceAll("\0", "�"), stderr: stderr.replaceAll("\0", "�"),
    durationMs: Math.min(5000, Math.round(elapsed() - started)),
  };
}

self.onmessage = async ({ data }) => {
  self.onmessage = null;
  try {
    const python = await initialize(data.files);
    results({ type: "ready" });
    results({ type: "result", result: execute(python, data.code, data.tests) });
  } catch (error) {
    console.error("Falha no worker Python.", error);
    results({ type: "error" });
  }
};
