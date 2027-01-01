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

/** Broad leaves without a picture of their own, and the narrow ones of the willow. */
const FIRST = ["sycamore", "oak", "birch", "willow"];
const NEEDLES = ["pine", "spruce"];

/** Every level of the picture, down to 4 × 4 texels for broad leaves. */
const BEFORE = { first: "40c3defbfadae380", willow: "656c98f95ea0f13f", spruce: "a331ade7828d0eae", pine: "75295edea782c84d", other: "eef82233001c75f2" };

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

test("broad leaves do not vanish when they are a few pixels tall", () => {
  for (const id of species.filter((name) => !NEEDLES.includes(name))) {
    const levels = makeLeafTexture(id).mipmaps;
    const share = alphas(levels[0]).filter((a) => a > 127).length / 256 ** 2;
    assert.equal(levels.at(-1).width, 2, id);
    const last = alphas(levels.at(-1));
    // Clear of the alpha test at 127.5, so that a graphics card may round either way.
    assert.ok(Math.max(...last) >= 132, `${id}: ${last}`);
    const mean = last.reduce((a, b) => a + b) / last.length / 255;
    // The narrow leaves of a willow lose more to smoothing, so they start out with more.
    assert.ok(Math.abs(mean / share - (id === "willow" ? 1.6 : 1.2)) < 0.07, `${id}: ${mean} of ${share}`);
  }
});

test("larger leaves, and all needles, are drawn as before", () => {
  for (const id of species) {
    const levels = makeLeafTexture(id).mipmaps;
    const first = FIRST.includes(id);
    assert.equal(fingerprint(!NEEDLES.includes(id) ? levels.filter(({ width }) => width >= 4) : levels), BEFORE[id] ?? (first ? BEFORE.first : BEFORE.other), id);
  }
});
