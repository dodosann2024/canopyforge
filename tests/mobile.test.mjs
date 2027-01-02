import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import * as THREE from "three";
import { createServer } from "vite";

// Leaf textures are painted on a canvas. What they show does not matter here.
const context = new Proxy({}, {
  get: (_, name) => (name === "getImageData" ? (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => ({ addColorStop() {} })),
  set: () => true,
});
globalThis.document = { createElement: () => ({ getContext: () => context }) };

let server;
let core;
let Tree;
let device;
let wind;
let windDir;
let hero;

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  core = await server.ssrLoadModule("/src/core/index.ts");
  ({ Tree } = await server.ssrLoadModule("/src/three/Tree.ts"));
  device = await server.ssrLoadModule("/src/ui/device.ts");
  wind = await server.ssrLoadModule("/src/ui/windTouch.ts");
  windDir = await server.ssrLoadModule("/src/ui/windDir.ts");
  hero = core.growTree(core.defaultParams("sycamore"));
});
after(() => server.close());

test("phones, tablets and desktops get their own quality", () => {
  const pick = (coarse, ipad, shortSide) => device.pickProfile({ coarse, ipad, shortSide });
  assert.deepEqual(pick(true, false, 390), { touch: true, quality: "mobile" });
  assert.deepEqual(pick(true, false, 820), { touch: true, quality: "low" });
  assert.deepEqual(pick(false, true, 1024), { touch: true, quality: "low" });
  assert.deepEqual(pick(false, false, 1080), { touch: false, quality: "medium" });
  // A small desktop window or a laptop with a touch screen keeps the desktop tree.
  assert.deepEqual(pick(false, false, 480), { touch: false, quality: "medium" });
});

test("growth reports every simulated year in order without changing the tree", () => {
  const params = { ...core.defaultParams("sycamore"), age: 12 };
  const years = [];
  const reported = core.growTree(params, (year, age) => years.push([year, age]));
  assert.deepEqual(years, Array.from({ length: 11 }, (_, i) => [i + 1, 12]));
  assert.deepEqual(reported.skeleton.position, core.growTree(params).skeleton.position);
});

test("the mobile tree is light and can drop what only playback needs", () => {
  const tree = Tree.fromResult(hero, { quality: "mobile", bark: { map: new THREE.Texture() } });
  const { woodTriangles, leafTriangles } = tree.getStats();
  assert.ok(woodTriangles + leafTriangles < 800000, `${woodTriangles} + ${leafTriangles} triangles`);
  const size = () => {
    const arrays = new Set();
    tree.object.traverse(({ geometry }) => {
      for (const a of geometry ? [...Object.values(geometry.attributes), geometry.index] : []) arrays.add((a.data ?? a).array);
    });
    return [...arrays].reduce((sum, array) => sum + array.byteLength, 0);
  };
  const before = size();
  tree.releasePlayback();
  assert.ok(size() < before * 0.75, `${before} -> ${size()} bytes`);
  assert.ok(size() < 35e6, `${size()} bytes`);
  assert.deepEqual([tree.getStats().woodTriangles, tree.getStats().leafTriangles], [woodTriangles, leafTriangles]);
  tree.object.traverse(({ geometry }) => geometry && assert.ok(geometry.index && geometry.attributes.position));
  tree.update(1 / 30, 0);
  tree.dispose();
});

const plot = { width: 370, height: 76, scale: 40 };
/** A finger press at x, y dragged to dx, dy away. */
function drag(clip, selected, x, y, dx, dy) {
  const hit = wind.hitGust(clip, plot, selected, x, y);
  assert.ok(hit, `nothing at ${x}, ${y}`);
  wind.dragGust(clip, plot, hit, { ...hit.gust }, [x, y], [x + dx, y + dy]);
  return hit;
}

test("a finger near a gust drags its time and peak", () => {
  const clip = core.defaultWindClip();
  const gust = clip.gusts[0];
  const { time, peak, length } = gust;
  const x = wind.plotX(clip, plot, time) + 12;
  const y = wind.plotY(plot, core.windSpeedAt(clip, time)) + 15;
  const hit = drag(clip, null, x, y, 37, -17);
  assert.equal(hit.kind, "gust");
  assert.equal(hit.gust, gust);
  assert.ok(Math.abs(gust.time - time - 1) < 1e-6, `moved ${gust.time - time} s`);
  assert.ok(Math.abs(gust.peak - peak - 10) < 1e-6, `raised ${gust.peak - peak} m/s`);
  assert.equal(gust.length, length);
  drag(clip, gust.id, wind.plotX(clip, plot, gust.time), wind.plotY(plot, core.windSpeedAt(clip, gust.time)), 9999, 9999);
  assert.ok(gust.time < clip.duration && gust.peak === 1);
});

test("either end of the selected gust changes its length", () => {
  for (const side of [-1, 1]) {
    const clip = core.defaultWindClip();
    const gust = clip.gusts[1];
    gust.length = 3;
    const { time, peak } = gust;
    const x = wind.plotX(clip, plot, time + 1.5 * side);
    assert.equal(drag(clip, gust.id, x, 40, 18.5 * side, 0).kind, "length");
    assert.ok(Math.abs(gust.length - 4) < 1e-6, `length ${gust.length}`);
    assert.deepEqual([gust.time, gust.peak], [time, peak]);
    drag(clip, gust.id, wind.plotX(clip, plot, time + 2 * side), 40, -9999 * side, 0);
    assert.equal(gust.length, wind.MIN_LENGTH);
  }
});

test("an empty stretch of the timeline grabs no gust", () => {
  const clip = core.defaultWindClip();
  clip.gusts.length = 1;
  assert.equal(wind.hitGust(clip, plot, null, wind.plotX(clip, plot, clip.gusts[0].time) + 80, 40), null);
});

test("wind heading wraps and keeps the default demo direction", () => {
  assert.ok(Math.abs(windDir.DEFAULT_HEADING - windDir.headingOf(-1, 0.18)) < 1e-9);
  assert.equal(windDir.wrapHeading(-10), 350);
  assert.equal(windDir.wrapHeading(370), 10);
  const [x, , z] = windDir.vectorOf(0);
  assert.ok(Math.abs(x - 1) < 1e-9 && Math.abs(z) < 1e-9);
  const left = windDir.vectorOf(180);
  assert.ok(left[0] < -0.999 && Math.abs(left[2]) < 1e-9);
  const back = windDir.vectorOf(windDir.DEFAULT_HEADING);
  const n = Math.hypot(-1, 0.18);
  assert.ok(Math.abs(back[0] + 1 / n) < 1e-9 && Math.abs(back[2] - 0.18 / n) < 1e-9);
});
