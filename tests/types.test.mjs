import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
let dir;

// A project with the package installed the way npm would do it, but only its declarations.
before(() => {
  dir = mkdtempSync(join(tmpdir(), "canopy-types-"));
  const home = join(dir, "node_modules", "canopyforge");
  mkdirSync(home, { recursive: true });
  execFileSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", join(root, "tsconfig.lib.json"), "--declarationDir", join(home, "dist")], { stdio: "inherit" });
  execFileSync(process.execPath, [join(root, "scripts/fix-declarations.mjs"), join(home, "dist")], { stdio: "inherit" });
  cpSync(join(root, "package.json"), join(home, "package.json"));
  for (const name of ["three", "react", "@react-three", "@types"]) symlinkSync(join(root, "node_modules", name), join(dir, "node_modules", name), "dir");
  cpSync(join(root, "tests/types"), dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), '{ "type": "module" }');
});
after(() => rmSync(dir, { recursive: true, force: true }));

function problems(file, options) {
  const program = ts.createProgram([join(dir, file)], {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    jsx: ts.JsxEmit.ReactJSX,
    skipLibCheck: true,
    types: [],
    ...options,
  });
  return ts.getPreEmitDiagnostics(program).map((d) => `${d.file?.fileName ?? ""}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`);
}

const resolutions = {
  bundler: { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler },
  nodenext: { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext },
};
for (const [name, options] of Object.entries(resolutions)) {
  test(`a TypeScript project can use the whole API with ${name} resolution`, () => assert.deepEqual(problems("consumer.ts", options), []));
  test(`a React Three Fiber project can use the components with ${name} resolution`, () => assert.deepEqual(problems("consumer-r3f.tsx", options), []));
}

test("the declarations themselves are free of errors", () => {
  const found = problems("consumer.ts", { ...resolutions.nodenext, skipLibCheck: false });
  assert.deepEqual(found.filter((text) => text.includes("canopyforge/dist")), []);
});

test("only the React entry knows about React", () => {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, path] of readFileSync(file, "utf8").matchAll(/from "([^"]+)"/g)) {
      assert.ok(!/react/.test(path), `${file} imports ${path}`);
      if (path.startsWith(".")) visit(join(file, "..", path.replace(/\.js$/, ".d.ts")));
    }
  };
  const { exports } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  for (const entry of [".", "./core"]) visit(join(dir, "node_modules/canopyforge", exports[entry].types));
  assert.ok(seen.size > 15);
});
