import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { PAGES, keyOf, readApi, readTranslations, textsOf } from "../website/api.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");
const items = readApi();
const guides = readdirSync(join(root, "website/guide"));

test("every public export is on exactly one page of the API reference", () => {
  const listed = Object.entries(PAGES).flatMap(([page, { names }]) => names.map((name) => keyOf(page, name)));
  assert.deepEqual([...listed].sort(), [...items.keys()].sort());
});

test("every export and every member has a comment", () => {
  const silent = [];
  for (const [key, item] of items) {
    if (!item.doc) silent.push(key);
    for (const member of item.members) if (!member.doc) silent.push(`${key}.${member.name}`);
  }
  assert.deepEqual(silent, []);
});

test("the Chinese reference is complete and has no leftovers", () => {
  const texts = new Set(textsOf(items));
  const chinese = readTranslations();
  assert.deepEqual([...texts].filter((text) => !chinese[text]), [], "not translated");
  assert.deepEqual(Object.keys(chinese).filter((text) => !texts.has(text)), [], "no longer used");
});

test("both languages have the same guides with the same code", () => {
  assert.deepEqual(readdirSync(join(root, "website/zh/guide")), guides);
  const code = (path) => [...read(path).matchAll(/```\w+\n([\s\S]*?)```/g)].map(([, block]) => block.replace(/\s*\/\/.*$/gm, "").replace(/>[^<>{}]+<\//g, "></"));
  for (const guide of guides) assert.deepEqual(code(`website/zh/guide/${guide}`), code(`website/guide/${guide}`), guide);
});

test("guides and README files import only what exists", () => {
  const known = { canopyforge: new Set(), "canopyforge/core": new Set(), "canopyforge/r3f": new Set(), "canopyforge/glb": new Set() };
  for (const item of items.values()) for (const entry of item.entries) known[entry].add(item.name);
  const files = [...readdirSync(root).filter((name) => /^README.*\.md$/.test(name)), ...guides.flatMap((name) => [`website/guide/${name}`, `website/zh/guide/${name}`])];
  let count = 0;
  for (const file of files) {
    for (const [, names, entry] of read(file).matchAll(/import \{([^}]+)\} from "(canopyforge[^"]*)"/g)) {
      for (const name of names.split(",").map((part) => part.trim())) {
        assert.ok(known[entry]?.has(name), `${file} imports ${name} from ${entry}`);
        count++;
      }
    }
  }
  assert.ok(count > 50);
});

test("all eight README files link the documentation and the examples, which exist", () => {
  const files = readdirSync(root).filter((name) => /^README.*\.md$/.test(name));
  assert.equal(files.length, 8);
  for (const file of files) {
    const text = read(file);
    assert.match(text, /https:\/\/dodosann2024\.github\.io\/canopyforge\/docs\//, file);
    const links = [...text.matchAll(/https:\/\/stackblitz\.com\/github\/dodosann2024\/canopyforge\/tree\/main\/(examples\/[\w-]+)\?file=([\w.]+)/g)];
    assert.deepEqual(links.map(([, folder]) => folder).sort(), readdirSync(join(root, "examples")).map((name) => `examples/${name}`), file);
    for (const [, folder, main] of links) assert.ok(existsSync(join(root, folder, main)), `${file}: ${folder}/${main}`);
  }
});
