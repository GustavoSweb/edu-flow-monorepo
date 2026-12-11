import { readFile } from "node:fs/promises";
import { join } from "node:path";

const directory = join(process.cwd(), "node_modules", "pyodide");
const assets = new Map<string, string>([
  ["pyodide.js", "text/javascript"], ["pyodide.asm.js", "text/javascript"],
  ["pyodide.asm.wasm", "application/wasm"], ["python_stdlib.zip", "application/zip"],
  ["pyodide-lock.json", "application/json"],
]);

export async function GET(_request: Request, { params }: { params: Promise<{ asset: string }> }) {
  const { asset } = await params;
  const type = assets.get(asset);
  if (!type) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await readFile(join(directory, asset))), {
    headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
