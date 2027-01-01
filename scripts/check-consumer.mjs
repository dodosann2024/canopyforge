// Install the packed package into an empty project and use it the way a reader of the docs would.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const { devDependencies } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const version = (name) => `${name}@"${devDependencies[name]}"`;
execSync("npm run build:lib", { cwd: root, stdio: "inherit" });
const pack = execSync("npm pack --silent --ignore-scripts", { cwd: root, encoding: "utf8" }).trim().split("\n").pop();
const dir = mkdtempSync(join(tmpdir(), "canopy-consumer-"));
const run = (command) => execSync(command, { cwd: dir, stdio: "inherit" });
try {
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "consumer", type: "module", private: true }, null, 2));
  run(`npm install "${join(root, pack)}" three@0.188.0`);
  writeFileSync(
    join(dir, "use.mjs"),
    `import { existsSync } from "node:fs";
import { growTree, defaultParams, foliageRetention } from "canopyforge/core";
import { createTree, createForest, createWeather } from "canopyforge";
import { exportTreeGlb } from "canopyforge/glb";
const grown = growTree(defaultParams("sycamore"));
if (grown.shoots.count < 1000) throw new Error("core grow failed");
if (foliageRetention(1) !== 0) throw new Error("season helper failed");
for (const make of [createTree, createForest, createWeather, exportTreeGlb]) if (typeof make !== "function") throw new Error("export missing");
if (existsSync("node_modules/react")) throw new Error("the core package must not bring React along");
console.log("consumer ok", grown.nodeCount, grown.shoots.count);
`,
  );
  run("node use.mjs");

  run(`npm install ${["react", "@react-three/fiber", "@types/react", "@types/three", "typescript"].map(version).join(" ")}`);
  writeFileSync(
    join(dir, "use-r3f.mjs"),
    `import { Collider, Tree, Forest, Weather, useTree, useForest, useWeather, useWind } from "canopyforge/r3f";
for (const part of [Collider, Tree, Forest, Weather, useTree, useForest, useWeather, useWind]) if (!part) throw new Error("React export missing");
console.log("React entry ok");
`,
  );
  run("node use-r3f.mjs");
  cpSync(join(root, "tests/types"), dir, { recursive: true });
  for (const [module, resolution] of [["esnext", "bundler"], ["nodenext", "nodenext"]]) {
    run(`npx tsc --noEmit --strict --skipLibCheck --target es2022 --jsx react-jsx --module ${module} --moduleResolution ${resolution} consumer.ts consumer-r3f.tsx`);
    console.log("types ok", resolution);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
  rmSync(join(root, pack), { force: true });
}
