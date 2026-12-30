import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "vite";

const SPECIES = ["sycamore", "oak", "pine", "birch", "willow"];
let server;
let core;
let hero;

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  core = await server.ssrLoadModule("/src/core/index.ts");
  hero = core.growTree(core.defaultParams("sycamore"));
});
after(() => server.close());

/** Radius that holds nine tenths of the foliage. The outermost twig alone is mostly luck. */
const crownRadius = ({ skeleton: s, shoots }) => {
  const r = Array.from(shoots.node, (i) => Math.hypot(s.position[i * 3], s.position[i * 3 + 2])).sort((a, b) => a - b);
  return r[Math.floor(r.length * 0.9)];
};

for (const id of SPECIES) {
  test(`${id} grows the same tree every time`, () => {
    const params = { ...core.defaultParams(id), age: 20 };
    const a = core.growTree(params);
    const b = core.growTree(params);
    assert.deepEqual(a.skeleton.position, b.skeleton.position);
    assert.deepEqual(a.shoots.node, b.shoots.node);
    assert.ok(a.height > 3, `height ${a.height}`);
    assert.ok(a.shoots.count > 200, `shoots ${a.shoots.count}`);
    assert.ok(a.skeleton.position.every(Number.isFinite));
  });
}

test("the default tree is a broad mature sycamore", () => {
  assert.equal(hero.params.species, "sycamore");
  assert.ok(hero.height > 16 && hero.height < 21, `height ${hero.height}`);
  const { bounds: b } = hero;
  const width = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  assert.ok(width > hero.height * 0.95, `width ${width}`);
  assert.ok(hero.skeleton.radius[0] > 0.3 && hero.skeleton.radius[0] < 0.6, `root radius ${hero.skeleton.radius[0]}`);
  // A clear bole: no leaves near the ground.
  for (let k = 0; k < hero.shoots.count; k++) assert.ok(hero.skeleton.position[hero.shoots.node[k] * 3 + 1] > 1);
});

test("parents precede children and living wood hangs on living wood", () => {
  const s = hero.skeleton;
  for (let i = 1; i < s.count; i++) {
    const p = s.parent[i];
    assert.ok(p >= 0 && p < i);
    assert.ok(s.birth[p] <= s.birth[i]);
    if (s.death[i] === Infinity) assert.ok(s.death[p] === Infinity && s.radius[p] >= s.radius[i] - 1e-6);
  }
});

test("a smaller branch angle narrows the crown", () => {
  // Competition for light makes single trees vary, so compare a small stand.
  const mean = (addAngle) => [1, 2, 3].reduce((sum, seed) => sum + crownRadius(core.growTree({ ...core.defaultParams("sycamore"), age: 30, seed, addAngle })) / 3, 0);
  const slim = mean(30);
  const wide = mean(57.3);
  assert.ok(slim < wide * 0.92, `${slim} vs ${wide}`);
});

test("growth playback is continuous", () => {
  let before = core.sampleGrowth(hero, 10);
  for (let year = 10.05; year < 11.2; year += 0.05) {
    const next = core.sampleGrowth(hero, year);
    assert.ok(Math.abs(next.height - before.height) < 0.2);
    let jump = 0;
    for (let i = 0; i < hero.skeleton.count; i++) {
      if (hero.skeleton.death[i] < 12) continue;
      jump = Math.max(jump, Math.abs(next.positions[i * 3 + 1] - before.positions[i * 3 + 1]));
    }
    assert.ok(jump < 0.35, `node jumped ${jump} m`);
    before = next;
  }
});

/** Run the solver and report the largest displacement of living nodes, by branch thickness. */
function blow(rig, speed, seconds, dt = 1 / 60) {
  const sway = new core.SwaySolver(rig);
  sway.setDirection(1, 0);
  for (let t = 0; t < seconds; t += dt) sway.step(dt, speed);
  return sway;
}

test("wind bends limbs more than the trunk and everything downwind", () => {
  const rig = core.buildWindRig(hero, 2000);
  const s = hero.skeleton;
  const shift = (speed) => {
    const sway = blow(rig, speed, 5);
    let top = 0;
    let tip = 0;
    let mean = 0;
    for (const i of hero.shoots.node) {
      const p = i * 3;
      const [x] = sway.pointAt(rig.nodeJoint[i], rig.nodeTwig[i], s.position[p], s.position[p + 1], s.position[p + 2]);
      mean += (x - s.position[p]) / hero.shoots.count;
      tip = Math.max(tip, x - s.position[p]);
    }
    for (let i = 0; i !== -1; i = s.next[i]) {
      if (s.position[i * 3 + 1] > 6) break;
      const p = i * 3;
      const [x] = sway.pointAt(rig.nodeJoint[i], rig.nodeTwig[i], s.position[p], s.position[p + 1], s.position[p + 2]);
      top = x - s.position[p];
    }
    return { trunk: top, tip, mean };
  };
  const breeze = shift(4);
  const storm = shift(30);
  assert.ok(breeze.mean < 0.4, `breeze moves the crown ${breeze.mean} m`);
  assert.ok(storm.mean > breeze.mean * 3, `storm ${storm.mean} m, breeze ${breeze.mean} m`);
  assert.ok(storm.tip > 2.5, `limb tips move ${storm.tip} m`);
  assert.ok(Math.abs(storm.trunk) < 0.6, `trunk at 6 m moves ${storm.trunk} m`);
});

test("branches keep their length and stay joined in a storm", () => {
  const rig = core.buildWindRig(hero, 2000);
  const s = hero.skeleton;
  const sway = blow(rig, 32, 4);
  const at = (i) => sway.pointAt(rig.nodeJoint[i], rig.nodeTwig[i], s.position[i * 3], s.position[i * 3 + 1], s.position[i * 3 + 2]);
  for (let i = 1; i < s.count; i += 7) {
    if (s.death[i] !== Infinity) continue;
    const p = s.parent[i];
    const a = at(i);
    const b = at(p);
    const rest = Math.hypot(...[0, 1, 2].map((c) => s.position[i * 3 + c] - s.position[p * 3 + c]));
    const now = Math.hypot(...a.map((v, c) => v - b[c]));
    assert.ok(now < rest * 1.6 + 0.03, `segment ${i} stretched from ${rest} to ${now}`);
  }
  // A leaf shoot uses the joint and twig of the node it grows from, so it moves with the wood by construction.
  for (const i of hero.shoots.node) assert.ok(rig.nodeJoint[i] < rig.jointCount && rig.nodeTwig[i] < rig.twigCount);
});

test("sway is stable at low frame rates and settles when the wind stops", () => {
  const rig = core.buildWindRig(hero, 2000);
  const sway = blow(rig, 45, 6, 1 / 8);
  assert.ok(sway.current.every(Number.isFinite));
  for (let t = 0; t < 30; t += 1 / 30) sway.step(1 / 30, 0);
  for (let j = 0; j < rig.jointCount; j++) assert.ok(Math.abs(sway.current[j * 8 + 3]) > 0.999, "joint did not return to rest");
});

test("the default wind clip builds from a breeze to a storm", () => {
  const curve = Array.from(core.sampleWindCurve(core.defaultWindClip(), 400));
  assert.ok(Math.min(...curve) < 6);
  assert.ok(Math.max(...curve) > 25);
});

test("leaf shedding is subtle by default and stronger in autumn", () => {
  const { options } = core.createLeafFall();
  const leaves = 300000;
  const breeze = core.detachChance(options, 4, 0, 1) * leaves;
  const storm = core.detachChance(options, 30, 0, 1) * leaves;
  assert.ok(breeze < 1, `${breeze} leaves/s in a breeze`);
  assert.ok(storm > 2 && storm < 25, `${storm} leaves/s in a storm`);
  assert.ok(core.detachChance({ ...options, mode: "autumn" }, 4, 0.8, 1) * leaves > 100);
  assert.equal(core.detachChance({ ...options, enabled: false }, 30, 0, 1), 0);
  assert.equal(core.foliageRetention(0), 1);
  assert.equal(core.foliageRetention(1), 0);
});

test("a fallen leaf drifts downwind and comes to rest on the ground", () => {
  const fall = core.createLeafFall({ seed: 4, maxAirborne: 8 });
  core.spawnFallingLeaf(fall, 0, 4, 0, 0.2, 1, 0, 12, 0.6);
  for (let i = 0; i < 400; i++) core.stepLeafFall(fall, 1 / 30, 1, 0, 12, i / 30);
  const [leaf] = fall.leaves;
  assert.ok(leaf.settled && leaf.y <= 0.03);
  assert.ok(leaf.x > 1);
});
