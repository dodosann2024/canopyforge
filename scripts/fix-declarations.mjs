// TypeScript keeps relative imports as they are written. Projects that use Node's own module
// resolution only find the declarations if those imports name the file.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(process.argv[2] ?? "dist");
for (const name of readdirSync(root, { recursive: true })) {
  if (!name.endsWith(".d.ts")) continue;
  const file = join(root, name);
  const text = readFileSync(file, "utf8").replace(/((?:from|import)\s*\(?\s*")(\.[^"]*)(")/g, (_, before, path, after) => {
    if (path.endsWith(".js")) return before + path + after;
    const target = join(dirname(file), path);
    const full = existsSync(`${target}.d.ts`) ? `${path}.js` : existsSync(join(target, "index.d.ts")) ? `${path}/index.js` : null;
    if (!full) throw new Error(`${name}: cannot find ${path}`);
    return before + full + after;
  });
  writeFileSync(file, text);
}
