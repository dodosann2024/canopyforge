import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;
execSync("npm run build:lib", { cwd: root, stdio: "inherit" });
const pack = execSync("npm pack --silent", { cwd: root, encoding: "utf8" }).trim().split("\n").pop();
const dir = mkdtempSync(join(tmpdir(), "canopy-consumer-"));
try {
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ name: "consumer", type: "module", private: true }, null, 2),
  );
  execSync(`npm install "${join(root, pack)}" three@0.188.0`, { cwd: dir, stdio: "inherit" });
  writeFileSync(
    join(dir, "use.mjs"),
    `import { growTree, defaultParams, foliageRetention } from "canopyforge/core";
import { createTree } from "canopyforge";
const grown = growTree(defaultParams("sycamore"), { quality: "low" });
if (grown.leaves.length < 100) throw new Error("core grow failed");
if (foliageRetention(1) !== 0) throw new Error("season helper failed");
if (typeof createTree !== "function") throw new Error("createTree missing");
console.log("consumer ok", grown.nodeCount, grown.leaves.length);
`,
  );
  execSync("node use.mjs", { cwd: dir, stdio: "inherit" });
} finally {
  rmSync(dir, { recursive: true, force: true });
  rmSync(join(root, pack), { force: true });
}
