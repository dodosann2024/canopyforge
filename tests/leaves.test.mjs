import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, test } from "node:test";
import { createServer } from "vite";

// Leaves are painted on a canvas. This one always shows a tapered blade, which is enough to check how it is scaled down.
const picture = (size) => {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = (y + 0.5) / size;
      data.fill(Math.abs((x + 0.5) / size - 0.5) < 0.42 * Math.sin(Math.PI * t) ** 0.7 * (0.4 + 0.6 * t) ? 255 : 0, (y * size + x) * 4, (y * size + x) * 4 + 4);
    }
  }
  return data;
};
const context = new Proxy({}, {
  get: (_, name) => (name === "getImageData" ? (_x, _y, size) => ({ data: picture(size) }) : () => ({ addColorStop() {} })),
  set: () => true,
});
globalThis.document = { createElement: () => ({ getContext: () => context }) };

/** Species of the first release with broad leaves. */
const FIRST = ["sycamore", "oak", "birch", "willow"];

/** Thin crowns, where the area drawn between the texels is held as well, as a share of the leaf. */
const THIN = { birch: 1.06, willow: 0.94 };

/** Every level of the picture, down to 4 × 4 texels for the first species. */
const BEFORE = { first: "40c3defbfadae380", pine: "a331ade7828d0eae", spruce: "a331ade7828d0eae", other: "e376748fcd26c78b" };

let server;
let species;
let makeLeafTexture;
before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  ({ SPECIES_IDS: species } = await server.ssrLoadModule("/src/core/index.ts"));
  ({ makeLeafTexture } = await server.ssrLoadModule("/src/three/textures.ts"));
});
after(() => server.close());

const alphas = ({ data }) => data.filter((_, i) => i % 4 === 3);
const fingerprint = (levels) => levels.reduce((hash, { data }) => hash.update(data), createHash("sha256")).digest("hex").slice(0, 16);

/** Share of the 2 × 2 level that passes the alpha test, with the filter of a graphics card between the texels. */
function drawn([a, b, c, d], steps = 64) {
  const at = (i) => Math.min(1, Math.max(0, ((i + 0.5) / steps) * 2 - 0.5));
  let n = 0;
  for (let y = 0; y < steps; y++) {
    for (let x = 0; x < steps; x++) {
      const [u, v] = [at(x), at(y)];
      if ((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v > 127.5) n++;
    }
  }
  return n / steps ** 2;
}

test("leaves of the first species do not vanish when they are a few pixels tall", () => {
  for (const id of FIRST) {
    const levels = makeLeafTexture(id).mipmaps;
    const share = alphas(levels[0]).filter((a) => a > 127).length / 256 ** 2;
    assert.equal(levels.at(-1).width, 2, id);
    const last = alphas(levels.at(-1));
    // Clear of the alpha test at 127.5, so that a graphics card may round either way.
    assert.ok(Math.max(...last) >= 132, `${id}: ${last}`);
    const mean = last.reduce((a, b) => a + b) / last.length / 255;
    // With so few texels in whole steps of 1/255, the area cannot be met exactly.
    if (THIN[id]) assert.ok(Math.abs(drawn(last) / share - THIN[id]) < 0.12, `${id}: ${drawn(last)} of ${share}`);
    else assert.ok(Math.abs(mean / share - 1.2) < 0.05, `${id}: ${mean} of ${share}`);
  }
});

test("larger leaves, and all leaves of the other species, are drawn as before", () => {
  for (const id of species) {
    const levels = makeLeafTexture(id).mipmaps;
    const first = FIRST.includes(id);
    assert.equal(fingerprint(first ? levels.filter(({ width }) => width >= 4) : levels), first ? BEFORE.first : (BEFORE[id] ?? BEFORE.other), id);
  }
});
