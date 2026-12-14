import { spawn } from "node:child_process";
import { build, context } from "esbuild";

const options = {
  entryPoints: ["src/main.ts"],
  outfile: "dist/main.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  alias: { "@eduflow/contracts": "../../packages/contracts/src/index.ts" },
  sourcemap: true,
  loader: { ".png": "binary" },
};

if (process.argv.includes("--watch")) {
  const watcher = await context(options);
  await watcher.rebuild();
  await watcher.watch();
  const server = spawn(process.execPath, ["--watch", options.outfile], { stdio: "inherit" });
  server.on("exit", async (code) => {
    await watcher.dispose();
    process.exitCode = code ?? 0;
  });
} else {
  await build(options);
}
