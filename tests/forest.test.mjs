import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import * as THREE from "three";
import { createServer } from "vite";

// Leaf textures are painted on a canvas. What they show does not matter here.
const context = new Proxy({}, {
  get: (_, name) => (name === "getImageData" ? (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) : () => ({ addColorStop() {} })),
  set: () => true,
});
globalThis.document = { createElement: () => ({ getContext: () => context }) };

let server;
let core;
let plans;
let Forest;
let Weather;

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  core = await server.ssrLoadModule("/src/core/index.ts");
  plans = await server.ssrLoadModule("/src/core/forest.ts");
  ({ Forest } = await server.ssrLoadModule("/src/three/Forest.ts"));
  ({ Weather } = await server.ssrLoadModule("/src/three/weather.ts"));
});
after(() => server.close());

const ONE = [{ weight: 1 }];
const spots = (layout) => Array.from({ length: layout.count }, (_, i) => [layout.position[i * 3], layout.position[i * 3 + 2]]);
const closest = (points) => {
  let best = Infinity;
  points.forEach(([x, z], i) => points.slice(i + 1).forEach(([a, b]) => (best = Math.min(best, Math.hypot(x - a, z - b)))));
  return best;
};

test("a plan always gives the same forest, and a seed gives another", () => {
  const plan = { count: 120, area: 100, seed: 5 };
  const a = core.scatterForest(plan, ONE);
  assert.deepEqual(a, core.scatterForest(plan, ONE));
  assert.notDeepEqual(a.position, core.scatterForest({ ...plan, seed: 6 }, ONE).position);
  assert.equal(a.count, 120);
  assert.ok(spots(a).every(([x, z]) => Math.abs(x) <= 50 && Math.abs(z) <= 50));
  assert.ok(closest(spots(a)) > 3, `trunks ${closest(spots(a))} m apart`);
});

test("spacing is a promise even when not every tree fits", () => {
  const layout = core.scatterForest({ count: 500, area: { radius: 20 }, spacing: 6 }, ONE);
  assert.ok(layout.count > 20 && layout.count < 60, `${layout.count} trees`);
  assert.ok(closest(spots(layout)) >= 6);
  assert.ok(spots(layout).every(([x, z]) => Math.hypot(x, z) <= 20));
});

test("clearings, keep and height shape the forest", () => {
  const layout = core.scatterForest({ count: 150, area: [120, 80], clearings: [{ x: 0, z: 0, radius: 15 }], keep: (x) => x < 40, height: (x, z) => x * 0.1 + z }, ONE);
  assert.equal(layout.count, 150);
  for (const [i, [x, z]] of spots(layout).entries()) {
    assert.ok(Math.hypot(x, z) >= 15 && x < 40 && Math.abs(z) <= 40);
    assert.ok(Math.abs(layout.position[i * 3 + 1] - (x * 0.1 + z)) < 1e-4);
  }
});

test("trees can be placed by hand", () => {
  const layout = core.scatterForest({ placements: [{ x: 1, z: 2, y: 3, yaw: 0.5, scale: 1.5, tree: 1 }, { x: -4, z: 0 }], height: () => 7 }, [{ weight: 1 }, { weight: 0 }]);
  assert.deepEqual([...layout.position], [1, 3, 2, -4, 7, 0]);
  assert.deepEqual([layout.yaw[0], layout.scale[0], layout.tree[0], layout.tree[1]], [0.5, 1.5, 1, 0]);
});

test("species share the variants and the trees by weight", () => {
  const trees = core.forestTrees({ species: [{ species: "oak", weight: 3 }, "birch"], variants: 4, seed: 2 });
  assert.deepEqual(trees.map((t) => t.params.species), ["oak", "oak", "oak", "birch"]);
  assert.ok(Math.abs(trees.reduce((sum, t) => sum + t.weight, 0) - 1) < 1e-9);
  assert.equal(new Set(trees.map((t) => t.params.seed)).size, 4);
  const { count, tree } = core.scatterForest({ count: 800, area: 400 }, trees);
  const oaks = tree.filter((t) => t < 3).length / count;
  assert.ok(Math.abs(oaks - 0.75) < 0.05, `${oaks} oaks`);
  // Every kind appears, however few variants there are.
  assert.equal(core.forestTrees({ species: core.SPECIES_IDS, variants: 1 }).length, core.SPECIES_IDS.length);
  const [own] = core.forestTrees({ species: [{ species: "pine", age: 12, variants: 1, params: { seed: 77 } }] });
  assert.deepEqual([own.params.age, own.params.seed], [12, 77]);
});

test("detail falls steadily with size and hands over to the impostor without a gap", () => {
  const budget = core.FOREST_BUDGET.medium;
  let before = plans.treeDetail(3000, budget, {});
  assert.deepEqual([before.level, before.keep, before.impostor], [0, 1, 0]);
  before = { ...before };
  for (let pixels = 2999; pixels > 1; pixels--) {
    const now = plans.treeDetail(pixels, budget, {});
    assert.ok(now.keep <= before.keep && before.keep - now.keep < 0.01, `leaves jump at ${pixels} pixels`);
    assert.ok(now.impostor >= before.impostor && now.impostor - before.impostor < 0.06, `impostor jumps at ${pixels} pixels`);
    // Something is always drawn, and a mesh level holds all the cards it has to show.
    assert.ok(now.level >= 0 || now.impostor === 1);
    if (now.level >= 0) assert.ok(now.keep <= plans.MESH_LEVELS[now.level] + 1e-6);
    before = now;
  }
  assert.deepEqual([before.level, before.impostor], [-1, 1]);
});

test("budgets rise with quality and detail is fitted to them", () => {
  const list = ["mobile", "low", "medium", "high"].map((q) => core.FOREST_BUDGET[q]);
  for (const key of ["triangles", "cards", "shadowRange", "leaves"]) for (let i = 1; i < 4; i++) assert.ok(list[i][key] > list[i - 1][key], key);
  assert.equal(plans.fitDetail(() => 10, 100), 1);
  const factor = plans.fitDetail((f) => f * 400, 100);
  assert.ok(factor <= 0.25 && factor > 0.24);
});

test("a gust reaches trees downwind later", () => {
  const trail = new plans.WindTrail();
  for (let i = 0; i < 120; i++) trail.push(2, 1 / 60);
  for (let i = 0; i < 60; i++) trail.push(12, 1 / 60);
  assert.ok(Math.abs(trail.at(0) - 12) < 1e-6);
  assert.ok(Math.abs(trail.at(0.8) - 12) < 1e-6);
  assert.ok(Math.abs(trail.at(1.2) - 2) < 1e-6);
});

/** A forest of small trees, looked at from one side. */
function small(options = {}) {
  const forest = new Forest({ count: 60, area: 80, species: ["birch", "pine"], variants: 2, quality: "mobile", bark: { map: new THREE.Texture() }, seed: 3, ...options });
  const camera = new THREE.PerspectiveCamera(50, 1.5, 0.1, 3000);
  const look = (from, at) => {
    camera.position.set(...from);
    camera.lookAt(...at);
    // Pictures for far trees need a graphics card. Pretend that they are there.
    for (const form of forest.forms) form.baked.leafy = true;
    for (let i = 0; i < 40; i++) forest.update(0.05, camera);
    return forest.getStats();
  };
  return { forest, camera, look };
}

test("a forest draws what the camera sees, within its budget", () => {
  const { forest, look } = small({ count: 400, area: 200 });
  const inside = look([0, 2, 0], [10, 3, 0]);
  assert.equal(inside.trees, 400);
  assert.ok(inside.visible > 20 && inside.visible < 250, `${inside.visible} visible`);
  assert.ok(inside.triangles <= core.FOREST_BUDGET.mobile.triangles * 1.02, `${inside.triangles} triangles`);
  assert.ok(inside.meshes[0] + inside.meshes[1] + inside.meshes[2] > 0 && inside.impostors > 0);
  assert.ok(inside.drawCalls < 24, `${inside.drawCalls} draw calls`);
  const far = look([0, 40, 900], [0, 0, 0]);
  assert.equal(far.impostors, 400);
  assert.ok(far.triangles === 800 && far.drawCalls <= 3);
  const away = look([0, 2, 900], [0, 2, 1800]);
  assert.deepEqual([away.visible, away.triangles], [0, 0]);
  forest.dispose();
});

test("trees stay on meshes until their impostor exists", () => {
  const { forest, camera } = small();
  camera.position.set(0, 20, 400);
  camera.lookAt(0, 0, 0);
  forest.update(0.05, camera);
  const { impostors, meshes, visible } = forest.getStats();
  assert.equal(impostors, 0);
  assert.equal(meshes[2], visible);
  forest.dispose();
});

test("only trees near the focus cast real shadows", () => {
  const { forest, camera } = small({ count: 300, area: 300 });
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight();
  sun.position.set(20, 50, 10);
  sun.castShadow = true;
  scene.add(sun, sun.target, forest.object);
  camera.position.set(0, 2, 0);
  camera.lookAt(20, 2, 0);
  const before = sun.position.clone().normalize();
  forest.aimShadow(sun, camera);
  forest.update(0.05, camera);
  const toward = sun.position.clone().sub(sun.target.position).normalize();
  assert.ok(toward.distanceTo(before) < 1e-6, "the light keeps its direction");
  const casting = forest.forms.reduce((sum, form) => sum + form.shadow.count, 0);
  assert.ok(casting > 0 && casting < 80, `${casting} trees cast a shadow`);
  assert.ok(forest.getStats().shadowTriangles > 0);
  forest.dispose();
});

test("the focus of shadows and weather glides while the camera climbs", () => {
  const { forest, camera } = small();
  let last = null;
  for (let y = 2; y < 120; y += 0.5) {
    camera.position.set(0, y, 40);
    camera.lookAt(0, 0, -30);
    forest.update(0.02, camera);
    const now = forest.lookingAt.clone();
    if (last) assert.ok(now.distanceTo(last) < 3, `moves ${now.distanceTo(last).toFixed(1)} m at a height of ${y} m`);
    last = now;
  }
  assert.ok(Math.abs(last.z + 30) < 1, "from high up it is the point the camera looks at");
  forest.dispose();
});

test("scatter moves the trees without growing new ones", () => {
  const { forest } = small();
  const grown = [...forest.results];
  forest.scatter({ count: 90, area: 120 });
  assert.equal(forest.getStats().trees, 90);
  assert.equal(forest.placement.count, 90);
  assert.deepEqual([...forest.results], grown);
  assert.throws(() => new Forest({ variants: 3, results: grown }), /needs 3 grown trees, got 2/);
  forest.dispose();
});

test("seasons reach deciduous trees and leave conifers alone", () => {
  const { forest, look } = small();
  const [birch, pine] = forest.forms;
  const has = (form) => "CF_YEAR" in (form.materials.card.defines ?? {});
  assert.ok(!has(birch) && !has(pine));
  forest.setYear(0.8);
  assert.ok(has(birch) && !has(pine));
  const autumn = look([0, 2, 30], [0, 4, 0]);
  forest.setYear(null);
  assert.equal(forest.getYear(), null);
  assert.ok(!has(birch));
  const summer = look([0, 2, 30], [0, 4, 0]);
  assert.equal(autumn.drawCalls, summer.drawCalls + 1, "loose leaves are one draw");
  forest.playYear(10, { from: 0.1 });
  look([0, 2, 30], [0, 4, 0]);
  assert.ok(Math.abs(forest.getYear() - 0.3) < 1e-6);
  assert.ok(forest.isYearPlaying);
  forest.pauseYear();
  assert.ok(!forest.isYearPlaying);
  forest.dispose();
});

test("weather acts on a forest like on a tree", () => {
  const { forest, camera } = small();
  const weather = new Weather({ quality: "mobile" });
  weather.add(forest);
  const on = () => "CF_WEATHER" in (forest.forms[0].materials.far.defines ?? {});
  assert.ok(!on());
  weather.set({ snow: 1 });
  weather.update(0.1, camera);
  assert.ok(on());
  for (let i = 0; i < 300; i++) {
    weather.update(0.1, camera);
    forest.update(0.1, camera);
  }
  assert.ok(forest.snowLoad > 0.3, `load ${forest.snowLoad}`);
  weather.set({ snow: 0 });
  weather.reset();
  assert.ok(!on() && forest.snowLoad === 0);
  weather.dispose();
  forest.dispose();
});

test("wind moves every level of detail and stops when it is switched off", () => {
  const { forest, look } = small();
  forest.setWind({ strength: 9, direction: [0, 0, 1] });
  look([0, 2, 30], [0, 4, 0]);
  assert.equal(forest.currentWindSpeed(), 9);
  assert.ok(forest.uniforms.cfWind.value.distanceTo(new THREE.Vector3(0, 0, 1)) < 1e-6);
  assert.ok(forest.windNow.every((speed) => speed > 8.9));
  forest.setWind({ enabled: false });
  assert.equal(forest.currentWindSpeed(), 0);
  forest.dispose();
  assert.equal(forest.object.children.length, 0);
});
