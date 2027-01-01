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
let contact;
let Tree;
let Forest;
let windShader;
const grown = {};

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  core = await server.ssrLoadModule("/src/core/index.ts");
  contact = await server.ssrLoadModule("/src/core/contact.ts");
  ({ Tree } = await server.ssrLoadModule("/src/three/Tree.ts"));
  ({ Forest } = await server.ssrLoadModule("/src/three/Forest.ts"));
  ({ windShader } = await server.ssrLoadModule("/src/three/windShader.ts"));
  for (const species of ["shrub", "cherry"]) grown[species] = core.growTree(core.defaultParams(species));
});
after(() => server.close());

const bark = { map: new THREE.Texture() };
function make(species, wind = 0) {
  const tree = Tree.fromResult(grown[species], { quality: "mobile", bark });
  tree.setWind({ strength: wind, direction: [1, 0, 0] });
  tree.setLeafFall({ enabled: false });
  return tree;
}
const points = (tree) => {
  const flat = tree.nodePositions();
  return [...new Set(tree.result.shoots.node)].map((i) => new THREE.Vector3(flat[i * 3], flat[i * 3 + 1], flat[i * 3 + 2]));
};
const farthest = (a, b) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));
const run = (tree, seconds, each = () => {}) => {
  for (let i = 0; i < seconds * 60; i++) {
    each(i / 60);
    tree.update(1 / 60);
  }
};

test("a ball walks through a bush: leaves make room and then swing back", () => {
  const tree = make("shrub");
  run(tree, 1);
  const rest = points(tree);
  const ball = { center: new THREE.Vector3(-4, 0.9, 0.3), radius: 0.5 };
  tree.addColliders([ball]);
  let met = 0;
  let inside = 0;
  let moved = 0;
  run(tree, 5, (t) => {
    if (Math.round(t * 60) % 20 === 0) {
      const now = points(tree);
      moved = Math.max(moved, farthest(now, rest));
      rest.forEach((p, i) => {
        if (p.distanceTo(ball.center) > ball.radius) return;
        met++;
        if (now[i].distanceTo(ball.center) < ball.radius * 0.85) inside++;
      });
    }
    ball.center.x = -4 + t * 1.6;
  });
  assert.ok(met > 200, `only ${met} leaves were in the way`);
  assert.ok(inside < met * 0.05, `${inside} of ${met} stay inside the ball`);
  assert.ok(moved > 0.4 && moved < 1.9, `moved ${moved} m`);
  // It swings past its place at least once before it comes to rest.
  const after = [];
  run(tree, 4, () => after.push(farthest(points(tree), rest)));
  assert.ok(after.at(-1) < 0.005, `still ${after.at(-1)} m off`);
  tree.dispose();
});

test("a trunk holds where a twig gives way", () => {
  const tree = make("cherry");
  run(tree, 1);
  const before = tree.nodePositions();
  tree.addColliders([{ start: [0.25, 0.3, 0], end: [0.25, 1.4, 0], radius: 0.3 }]);
  run(tree, 2);
  const now = tree.nodePositions();
  const trunk = Array.from({ length: tree.result.nodeCount }, (_, i) => i).filter((i) => tree.result.skeleton.radius[i] > 0.06);
  for (const i of trunk) assert.ok(Math.hypot(...[0, 1, 2].map((c) => now[i * 3 + c] - before[i * 3 + c])) < 0.02);
  // The same capsule high up in the crown parts it.
  const rest = points(tree);
  tree.removeColliders();
  const at = rest.reduce((a, b) => (b.y > a.y ? b : a)).clone();
  tree.addColliders([{ center: at, radius: 0.4, force: 60 }]);
  run(tree, 1);
  assert.ok(farthest(points(tree), rest) > 0.25);
  tree.dispose();
});

test("a push knocks branches aside, in its direction, and dies out", () => {
  const tree = make("shrub");
  tree.object.position.set(20, 1, -5);
  tree.object.rotation.y = 2;
  tree.object.scale.setScalar(1.5);
  run(tree, 1);
  const world = () => points(tree).map((p) => tree.object.localToWorld(p));
  const rest = world();
  tree.push([20, 2.4, -5], [0, 0, 25]);
  run(tree, 0.1);
  const mean = world().reduce((sum, p, i) => sum.add(p.sub(rest[i])), new THREE.Vector3()).divideScalar(rest.length);
  assert.ok(mean.z > 0.05 && Math.abs(mean.x) < mean.z * 0.4, `moved by ${mean.toArray()}`);
  run(tree, 5);
  assert.ok(farthest(world(), rest) < 0.005);
  tree.dispose();
});

test("contact is compiled in only once it is used, and without any the motion is the same", () => {
  const [plain, ready] = [make("shrub", 9), make("shrub", 9)];
  const has = (tree) => tree.object.children.some((mesh) => "CF_TOUCH" in (mesh.material?.defines ?? {}));
  assert.ok(!has(ready));
  ready.addColliders([]);
  assert.ok(has(ready) && !has(plain));
  ready.addColliders([{ center: [500, 0, 0], radius: 1 }]);
  run(plain, 2);
  run(ready, 2);
  assert.deepEqual(ready.nodePositions(), plain.nodePositions());
  plain.dispose();
  ready.dispose();
});

test("a slow frame rate does not let a body tunnel or the branches explode", () => {
  const tree = make("shrub", 12);
  const ball = { center: new THREE.Vector3(-3, 1, 0), radius: 0.5 };
  tree.addColliders([ball]);
  tree.update(0.1);
  let most = 0;
  for (let i = 0; i < 40; i++) {
    ball.center.x += 0.3;
    tree.update(0.1);
    assert.ok(tree.nodePositions().every(Number.isFinite));
    most = Math.max(most, ...points(tree).map((p) => p.length()));
  }
  assert.ok(most < 4, `a leaf got ${most} m away`);
  tree.dispose();
});

const body = (x, y, z, radius) => ({ now: Float64Array.of(x, y, z, x, y, z), before: Float64Array.of(x, y, z, x, y, z), radius, force: 250 });
const move = (b, x, y, z) => {
  b.before.set(b.now);
  b.now.set([x, y, z, x, y, z]);
};

test("the cells of a forest give way, swing back and serve places far apart", () => {
  const field = new contact.TouchField();
  const b = body(0, 1, 0, 0.6);
  for (let i = 0; i < 30; i++) field.step(1 / 60, [b]);
  const beside = field.at(0.35, 1, 0);
  assert.ok(beside[0] > 0.1 && Math.abs(beside[2]) < 0.12, `${beside}`);
  assert.ok(field.low[0] < -0.6 && field.high[0] > 0.6);
  assert.deepEqual(field.at(0.35 + contact.TOUCH_GRID.size[0] * contact.TOUCH_GRID.cell, 1, 0), [0, 0, 0], "a repeat of the grid is another place");
  let back = 0;
  for (let i = 0; i < 300; i++) {
    field.step(1 / 60, []);
    back = Math.min(back, field.at(0.35, 1, 0)[0]);
  }
  assert.ok(back < -0.02, "it swings past its place");
  assert.ok(field.still);
  for (const x of [-400.2, 333.3]) {
    move(b, x, 1, -77);
    for (let i = 0; i < 30; i++) {
      move(b, x, 1, -77);
      field.step(1 / 60, [b]);
    }
    assert.ok(field.at(x + 0.35, 1, -77)[0] > 0.1, `nothing moves at x = ${x}`);
  }
});

test("a push on a forest dies out", () => {
  const field = new contact.TouchField();
  field.push(3, 1, 2, 0, 0, 30, 1.2);
  let most = 0;
  for (let i = 0; i < 30; i++) {
    field.step(1 / 60, []);
    most = Math.max(most, field.at(3, 1, 2)[2]);
  }
  assert.ok(most > 0.2 && most < 0.9, `${most} m`);
  for (let i = 0; i < 400; i++) field.step(1 / 60, []);
  assert.ok(field.still);
});

test("a forest takes colliders and pushes, and leaves far pictures alone", () => {
  const forest = new Forest({ count: 40, area: 50, species: ["shrub"], variants: 1, quality: "mobile", bark, seed: 3 });
  const camera = new THREE.PerspectiveCamera(50, 1.5, 0.1, 3000);
  camera.position.set(0, 2, 10);
  camera.lookAt(0, 1, 0);
  const [form] = forest.forms;
  const has = (material) => "CF_TOUCH" in (material.defines ?? {});
  assert.ok(!has(form.materials.card));
  const ball = { center: new THREE.Vector3(0, 1, 0), radius: 0.5 };
  forest.addColliders([ball, { center: [500, 1, 0], radius: 1 }]);
  assert.ok(has(form.materials.card) && has(form.materials.branch) && has(form.depth.card) && has(form.depth.branch) && !has(form.materials.far));
  forest.update(1 / 60, camera);
  const { cfBodyCount, cfBodies, cfFieldLow, cfFieldHigh } = forest.uniforms;
  assert.equal(cfBodyCount.value, 1, "the one far away waits");
  assert.deepEqual([...cfBodies.value.slice(0, 4)], [0, 1, 0, 0.5]);
  assert.ok(cfFieldLow.value.x < 0 && cfFieldHigh.value.x > 0);
  forest.removeColliders();
  for (let i = 0; i < 600; i++) forest.update(1 / 60, camera);
  assert.equal(cfBodyCount.value, 0);
  assert.deepEqual(cfFieldHigh.value.toArray(), [0, 0, 0]);
  forest.push(ball.center, [10, 0, 0]);
  forest.update(1 / 60, camera);
  assert.ok(cfFieldHigh.value.x > 0);
  // Thin wood and leaves follow a touch, the foot of each stem does not.
  const give = form.parts.cards.attributes.aGive.array;
  assert.ok(give.every((g) => g >= 0 && g <= 1) && give.reduce((a, b) => a + b) / give.length > 0.8);
  const { aGive, position } = form.parts.wood.fine.attributes;
  for (let i = 0; i < position.count; i++) if (position.getY(i) <= 0) assert.equal(aGive.getX(i), 0);
  forest.dispose();
});

test("a wind tells the present, the past and the future alike", () => {
  const wind = core.createWind({ direction: [0, 0, 2], strength: 6, gustiness: 0.5 });
  wind.gust({ peak: 20, length: 2, delay: 1 });
  const place = [3, 4, 60];
  const told = [0.5, 1, 2, 4, 5.5, 6].map((t) => [t, wind.speedAt(place, t)]);
  const seen = new Map();
  for (let i = 1; i <= 600; i++) {
    wind.update(1 / 60);
    seen.set(i, wind.speedAt(place));
  }
  for (const [t, speed] of told) {
    assert.ok(Math.abs(seen.get(Math.round(t * 60)) - speed) < 0.02, `forecast for ${t} s`);
    assert.ok(Math.abs(wind.speedAt(place, t) - speed) < 0.02, `memory of ${t} s`);
  }
  const { x, y, z } = wind.sample(place);
  assert.ok(x === 0 && y === 0 && Math.abs(z - wind.speedAt(place)) < 1e-9);
  const out = new THREE.Vector3();
  assert.equal(wind.sample(new THREE.Vector3(...place), undefined, out), out);
  assert.equal(out.z, z);
});

test("a gust travels with the wind, and its speed does not depend on the frame rate", () => {
  const arrival = (at, dt) => {
    const wind = core.createWind({ direction: [1, 0, 0], strength: 2, gustiness: 0 });
    wind.gust({ peak: 25, length: 2 });
    let best = [0, 0];
    for (let i = 0; i < 12 / dt; i++) {
      wind.update(dt);
      const speed = wind.gustAt(at, 0);
      if (speed > best[1]) best = [wind.time, speed];
    }
    return best;
  };
  const [near, peak] = arrival(0, 1 / 60);
  assert.ok(Math.abs(near - 1) < 0.05 && Math.abs(peak - 25) < 0.2);
  assert.ok(Math.abs(arrival(70, 1 / 60)[0] - near - 5) < 0.05);
  assert.ok(Math.abs(arrival(70, 1 / 24)[0] - near - 5) < 0.06);
});

test("a wind can be switched off, turned and given a curve", () => {
  const wind = core.createWind({ strength: 8 });
  wind.set({ enabled: false });
  wind.update(0.1);
  assert.equal(wind.speed, 0);
  wind.set({ enabled: true, curve: core.defaultWindClip(), direction: { x: -3, y: 9, z: 0 } });
  for (let i = 0; i < 60; i++) wind.update(1 / 60);
  assert.ok(Math.abs(wind.speed - core.windSpeedAt(core.defaultWindClip(), wind.time)) < 0.05);
  assert.deepEqual([wind.direction.x, wind.direction.z], [-1, 0]);
  wind.set({ height: () => 100 });
  assert.ok(wind.speedAt([0, 100, 0]) > 0);
});

test("branches of a tree feel exactly what the shared wind tells", () => {
  const wind = core.createWind({ direction: [0.3, 0, 1], strength: 9 });
  const tree = make("cherry");
  tree.object.position.set(12, 2, 30);
  tree.object.rotation.y = 1.1;
  tree.object.scale.setScalar(1.3);
  tree.setWind(wind);
  for (let i = 0; i < 90; i++) {
    wind.update(1 / 60);
    tree.update(1 / 60);
  }
  const { rest, jointCount } = tree.sway.rig;
  for (let j = 1; j < jointCount; j += 7) {
    const at = tree.object.localToWorld(new THREE.Vector3().fromArray(rest, j * 3));
    assert.ok(Math.abs(tree.sway.felt[j] - wind.speedAt(at)) < 1e-3);
  }
  const at = new THREE.Vector3(12, 8, 30);
  assert.deepEqual(tree.sampleWind(at), wind.sample(at));
  assert.ok(tree.windDirection.distanceTo(new THREE.Vector3(0.3, 0, 1).normalize()) < 1e-6);
  assert.equal(tree.currentWindSpeed(), wind.gustAt(12, 30));
  // And back to a wind of its own.
  tree.setWind({ strength: 4, direction: [1, 0, 0] });
  for (let i = 0; i < 300; i++) tree.update(1 / 60);
  assert.equal(tree.currentWindSpeed(), 4);
  const own = tree.sampleWind([12, 14, 30]);
  assert.ok(own.x > 1 && own.x < 8 && own.z === 0);
  tree.dispose();
});

test("trees of a forest follow the shared wind at their crowns", () => {
  const forest = new Forest({ count: 30, area: 120, species: ["shrub"], variants: 1, quality: "mobile", bark, seed: 3 });
  const camera = new THREE.PerspectiveCamera();
  const wind = core.createWind({ direction: [1, 0, 0], strength: 3, origin: [-60, 0, 0] });
  forest.setWind(wind);
  wind.gust({ peak: 20, length: 3 });
  for (let i = 0; i < 200; i++) {
    wind.update(1 / 60);
    forest.update(1 / 60, camera);
  }
  const { position, scale, count } = forest.placement;
  const top = forest.forms[0].parts.crown[0];
  for (let i = 0; i < count; i++) {
    const speed = wind.speedAt([position[i * 3], position[i * 3 + 1] + top * scale[i], position[i * 3 + 2]]);
    assert.ok(Math.abs(forest.windNow[i] - speed) < 1e-4);
  }
  assert.ok(Math.max(...forest.windNow) > Math.min(...forest.windNow) * 2, "the gust has reached only some of them");
  assert.ok(forest.uniforms.cfWind.value.distanceTo(new THREE.Vector3(1, 0, 0)) < 1e-6);
  forest.setWind({ strength: 5 });
  for (let i = 0; i < 900; i++) forest.update(1 / 60, camera);
  const own = forest.sampleWind([0, 2, 0]);
  assert.ok(Math.abs(Math.hypot(own.x, own.z) - 5) < 1e-6);
  forest.dispose();
});

test("the shader gets the numbers that the sampler uses", () => {
  const wind = core.createWind({ direction: [1, 0, 1], strength: 7 });
  const shader = windShader(wind);
  for (let i = 0; i < 5000; i++) wind.update(1 / 50);
  shader.update();
  const { windHistory, windClock, windEddies, windFrame } = shader.uniforms;
  const data = windHistory.value.image.data;
  const at = windClock.value.x + data.length;
  const i = Math.floor(at);
  const speed = data[i % data.length] + (data[(i + 1) % data.length] - data[i % data.length]) * (at - i);
  assert.ok(Math.abs(speed - wind.speed) < 1e-4);
  assert.ok(Math.abs(windFrame.value.x - Math.SQRT1_2) < 1e-6);
  assert.ok(windEddies.value.toArray().every((phase) => Math.abs(phase) < 7));
  assert.match(shader.glsl, /vec3 windAt\(vec3 position, float ground\)/);
  shader.dispose();
});
