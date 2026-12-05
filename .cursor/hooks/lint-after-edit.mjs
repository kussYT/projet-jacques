import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;

try {
  const filePath = JSON.parse(raw).file_path;
  const eslint = path.join(process.cwd(), "node_modules", ".bin", process.platform === "win32" ? "eslint.cmd" : "eslint");
  const lintable = typeof filePath === "string" && /\.(ts|tsx|js|jsx|mjs)$/.test(filePath) && !filePath.includes("/src/generated/");

  if (lintable && existsSync(eslint)) {
    // Windows: Node ne lance pas .cmd sans shell ; sinon status reste null.
    const result = spawnSync(eslint, ["--fix", filePath], {
      encoding: "utf8",
      shell: process.platform === "win32",
    });
    if (result.error) process.stderr.write(`lint-after-edit : ${result.error}\n`);
    else if (result.status !== 0) process.stderr.write(`${result.stdout}${result.stderr}`);
  }
} catch (error) {
  process.stderr.write(`lint-after-edit ignoré : ${error}\n`);
}
