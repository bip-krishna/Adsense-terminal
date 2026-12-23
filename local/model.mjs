import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";
if (
  !existsSync(".local/runtime/llama-server") ||
  !existsSync(".local/test.gguf")
)
  throw Error(
    "This optional test runtime is only present on the development Mac. Connect a local provider in the app instead.",
  );
if (!existsSync(".local/model-key")) {
  writeFileSync(".local/model-key", randomBytes(32).toString("hex"), {
    mode: 0o600,
    flag: "wx",
  });
}
console.log("Starting Qwen2.5-0.5B for local testing on 127.0.0.1:18085");
const proc = spawn(
  ".local/runtime/llama-server",
  [
    "-m",
    ".local/test.gguf",
    "--host",
    "127.0.0.1",
    "--port",
    "18085",
    "-c",
    "4096",
    "-np",
    "1",
    "-ngl",
    "0",
    "--alias",
    "Qwen2.5-0.5B",
    "--no-ui",
    "--offline",
    "--api-key-file",
    ".local/model-key",
    "--log-disable",
  ],
  { stdio: "inherit" },
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => proc.kill(signal));
proc.on("exit", (code) => process.exit(code ?? 0));
