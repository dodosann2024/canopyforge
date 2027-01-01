// Build every project in examples/ against the library as it is now, not against the version they pin.
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const pack = execSync("npm pack --silent", { cwd: root, encoding: "utf8" }).trim().split("\n").pop();
const dir = mkdtempSync(join(tmpdir(), "canopy-examples-"));
try {
  for (const name of readdirSync(join(root, "examples"))) {
    const project = join(dir, name);
    cpSync(join(root, "examples", name), project, { recursive: true, filter: (path) => !path.includes("node_modules") });
    const manifest = JSON.parse(readFileSync(join(project, "package.json"), "utf8"));
    manifest.dependencies.canopyforge = `file:${join(root, pack)}`;
    writeFileSync(join(project, "package.json"), JSON.stringify(manifest, null, 2));
    execSync("npm install --no-audit --no-fund && npm run build", { cwd: project, stdio: "inherit" });
    console.log("example ok", name);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
  rmSync(join(root, pack), { force: true });
}
