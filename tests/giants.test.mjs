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

const GIANTS = ["grandSakura", "ancientSakura", "worldTree"];
const HANG = 1;
const CLING = 2;

let server;
let core;
let forest;
let parts;
let glb;
let Tree;
const grown = {};

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  core = await server.ssrLoadModule("/src/core/index.ts");
  forest = await server.ssrLoadModule("/src/core/forest.ts");
  parts = await server.ssrLoadModule("/src/three/forestParts.ts");
  glb = await server.ssrLoadModule("/src/glb/index.ts");
  ({ Tree } = await server.ssrLoadModule("/src/three/Tree.ts"));
  for (const id of GIANTS) grown[id] = core.growTree(core.defaultParams(id));
});
after(() => server.close());

const living = ({ skeleton: s }, hold) => Array.from({ length: s.count }, (_, i) => i).filter((i) => s.death[i] === Infinity && (hold === undefined || (s.hold?.[i] ?? 0) === hold));
const place = ({ skeleton: s }, i) => new THREE.Vector3().fromArray(s.position, i * 3);
/** Reach of the shoots from the trunk, to each side. */
function reach(r) {
  const x = Array.from(r.shoots.node, (i) => r.skeleton.position[i * 3]);
  const z = Array.from(r.shoots.node, (i) => r.skeleton.position[i * 3 + 2]);
  return { left: -Math.min(...x), right: Math.max(...x), back: -Math.min(...z), front: Math.max(...z) };
}
const bark = { map: new THREE.Texture() };
const make = (id, quality = "mobile") => {
  const tree = Tree.fromResult(grown[id], { quality, bark });
  tree.setLeafFall({ enabled: false });
  return tree;
};
const run = (tree, seconds) => {
  for (let i = 0; i < seconds * 60; i++) tree.update(1 / 60);
};

test("the giants have the size of their models", () => {
  const sizes = { grandSakura: [16.5, 20, 33, 39], ancientSakura: [12, 16, 26, 36], worldTree: [40, 47, 84, 100] };
  for (const [id, [low, high, narrow, wide]] of Object.entries(sizes)) {
    for (const seed of [1, 2, 3]) {
      const r = seed === 1 ? grown[id] : core.growTree({ ...core.defaultParams(id), seed });
      const { left, right } = reach(r);
      assert.ok(r.height > low && r.height < high, `${id} is ${r.height} m tall`);
      assert.ok(left + right > narrow && left + right < wide, `${id} is ${left + right} m wide`);
    }
  }
});

test("the grand cherry is even, the ancient one has a dome and a low wing", () => {
  for (const seed of [1, 2, 3, 4]) {
    const grand = core.growTree({ ...core.defaultParams("grandSakura"), seed });
    const sides = Object.values(reach(grand));
    assert.ok(Math.min(...sides) > Math.max(...sides) * 0.85, `seed ${seed}: ${sides}`);

    const old = core.growTree({ ...core.defaultParams("ancientSakura"), seed });
    const { left, right } = reach(old);
    assert.ok(right > left * 1.15, `seed ${seed}: the wing reaches ${right} m, the dome ${left} m`);
    // Halfway out the dome is still high, while the end of the wing stays close to the ground.
    const top = (from, to) => Math.max(...Array.from(old.shoots.node).filter((i) => old.skeleton.position[i * 3] >= from && old.skeleton.position[i * 3] <= to).map((i) => old.skeleton.position[i * 3 + 1]));
    assert.ok(top(-left * 0.6, -left * 0.4) > old.height * 0.68, `seed ${seed}: dome ${top(-left * 0.6, -left * 0.4)} of ${old.height}`);
    assert.ok(top(right * 0.85, right) < old.height * 0.55, `seed ${seed}: wing ${top(right * 0.85, right)} of ${old.height}`);
  }
});

test("boughs of both cherries sweep far out, low over the ground", () => {
  for (const id of ["grandSakura", "ancientSakura"]) {
    const r = grown[id];
    const { right } = reach(r);
    const low = living(r).filter((i) => {
      const p = place(r, i);
      return r.skeleton.radius[i] > 0.05 && p.y < 4.5 && Math.hypot(p.x, p.z) > right * 0.5;
    });
    assert.ok(low.length > 10, `${id} has ${low.length}`);
  }
});

test("vines of every length hang from the boughs and climb the trunk of the world tree", () => {
  const r = grown.worldTree;
  const { parent, hold, position } = r.skeleton;
  for (const id of ["grandSakura", "ancientSakura"]) assert.equal(grown[id].skeleton.hold, undefined, id);
  const drop = new Map();
  const ends = new Set(living(r, HANG));
  for (const i of living(r, HANG)) {
    ends.delete(parent[i]);
    const up = drop.get(parent[i]) ?? { top: position[parent[i] * 3 + 1] };
    drop.set(i, up);
  }
  const lengths = [...ends].map((i) => drop.get(i).top - position[i * 3 + 1]).sort((a, b) => a - b);
  assert.ok(lengths.length > 150, `${lengths.length} vines`);
  assert.ok(lengths.at(-1) > 12 && lengths[Math.floor(lengths.length * 0.1)] < lengths.at(-1) * 0.5, `from ${lengths[0]} to ${lengths.at(-1)} m`);
  assert.ok(living(r, HANG).every((i) => position[i * 3 + 1] > 0), "no vine goes into the ground");
  assert.ok(living(r, CLING).length > 200);
  // Lianas have leaves, aerial roots are bare.
  const leafy = new Set(r.shoots.node);
  const hanging = living(r, HANG).filter((i) => leafy.has(i)).length;
  assert.ok(hanging > 500 && hanging < living(r, HANG).length);
});

test("vines swing in the wind, more in a storm, without stretching, and come to rest", () => {
  const r = grown.worldTree;
  const { parent } = r.skeleton;
  for (const joints of [1200, 8000]) {
    const rig = core.buildWindRig(r, joints);
    const sway = new core.SwaySolver(rig);
    sway.setDirection(1, 0);
    const at = (i) => new THREE.Vector3(...sway.pointAt(rig.nodeJoint[i], rig.nodeTwig[i], ...place(r, i).toArray()));
    const held = new Set(living(r, HANG).map((i) => parent[i]));
    const tips = living(r, HANG).filter((i) => !held.has(i));
    const shift = () => tips.reduce((sum, i) => sum + at(i).x - r.skeleton.position[i * 3], 0) / tips.length;
    const blow = (wind, seconds) => {
      for (let i = 0; i < seconds * 60; i++) sway.step(1 / 60, wind);
      return shift();
    };
    const breeze = blow(3, 12);
    const storm = blow(14, 12);
    assert.ok(breeze > 0.1 && breeze < 1.5, `${joints} joints: ${breeze} m in a breeze`);
    assert.ok(storm > breeze * 3 && storm < 9, `${joints} joints: ${storm} m in a storm`);
    for (const i of living(r, HANG)) {
      const rest = place(r, i).distanceTo(place(r, parent[i]));
      assert.ok(Math.abs(at(i).distanceTo(at(parent[i])) - rest) < rest * 0.15 + 0.02, `node ${i} stretches`);
    }
    // What grips the bark moves with the trunk only.
    for (const i of living(r, CLING)) assert.ok(at(i).distanceTo(place(r, i)) < 0.6);
    assert.ok(Math.abs(blow(0, 60)) < 0.05);
  }
});

test("a ball pushes a hanging vine aside, and a push sets it swinging", () => {
  const r = grown.worldTree;
  const held = new Set(living(r, HANG).map((i) => r.skeleton.parent[i]));
  const tip = living(r, HANG).filter((i) => !held.has(i)).sort((a, b) => r.skeleton.position[a * 3 + 1] - r.skeleton.position[b * 3 + 1])[0];
  const tree = make("worldTree");
  tree.setWind({ strength: 0 });
  run(tree, 0.5);
  const now = () => new THREE.Vector3().fromArray(tree.nodePositions(), tip * 3);
  const rest = now();
  const ball = { center: rest.clone().add(new THREE.Vector3(0.3, 0.4, 0)), radius: 0.8 };
  tree.addColliders([ball]);
  run(tree, 2);
  assert.ok(now().distanceTo(ball.center) > 0.65, `${now().distanceTo(ball.center)} m from the centre of the ball`);
  tree.removeColliders();
  run(tree, 40);
  assert.ok(now().distanceTo(rest) < 0.1, "it hangs still again");
  tree.push(rest, [25, 0, 0], 1.5);
  let far = 0;
  for (let i = 0; i < 60; i++) {
    tree.update(1 / 60);
    far = Math.max(far, now().distanceTo(rest));
  }
  assert.ok(far > 0.15 && far < 6, `swings ${far} m`);
  tree.dispose();
});

test("both cherries bloom in their own pink, and the world tree stays green", () => {
  for (const id of GIANTS) {
    const tree = make(id);
    const leaves = (time) => {
      tree.setYear(time);
      tree.update(1 / 30);
      return tree.getStats().attachedLeaves;
    };
    const full = leaves(0.5);
    assert.equal(leaves(0.97), id === "worldTree" ? full : 0, id);
    assert.equal(leaves(0.28), full, `${id} in flower`);
    tree.dispose();
  }
  const { look } = core.SPECIES.grandSakura;
  assert.ok(look.flower.tint[0] > look.flower.tint[1] && look.flower.petal > 0.03);
  assert.equal(core.SPECIES.cherry.look.flower, undefined, "the cherry keeps its flowers");
});

test("giants stay within reach of real time at every quality", () => {
  const most = { mobile: 0.6e6, low: 1.2e6, medium: 2e6, high: 5.5e6 };
  for (const id of GIANTS) {
    let last = 0;
    for (const [quality, limit] of Object.entries(most)) {
      const tree = make(id, quality);
      const { woodTriangles, leafTriangles } = tree.getStats();
      const triangles = woodTriangles + leafTriangles;
      assert.ok(triangles > last && triangles < limit, `${id} has ${triangles} triangles at ${quality}`);
      last = triangles;
      for (const mesh of tree.object.children) for (const a of Object.values(mesh.geometry?.attributes ?? {})) assert.ok(a.array.every(Number.isFinite), `${id} ${quality} ${mesh.name}`);
      tree.dispose();
    }
  }
});

test("buttress roots spread far beyond the trunk", () => {
  const r = grown.worldTree;
  const tree = make("worldTree", "medium");
  const wood = tree.object.children.find((m) => /wood/i.test(m.name) || m.geometry?.index);
  const p = wood.geometry.attributes.position;
  let wide = 0;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0 && p.getY(i) < 1) wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)));
  assert.ok(wide > r.skeleton.radius[0] * 2 && wide > 10, `${wide} m`);
  tree.dispose();
});

test("forests give giants room", () => {
  const pitch = (species) => forest.usualPitch({ species });
  assert.equal(pitch("oak"), 9);
  assert.equal(pitch("shrub"), 3);
  assert.ok(pitch("worldTree") > 70 && pitch("grandSakura") > 28);
  const plan = { species: [{ species: "worldTree", weight: 1 }, { species: "maple", weight: 6 }], count: 400, seed: 3 };
  const kinds = forest.forestTrees(plan);
  const { count, position, tree } = forest.scatterForest(plan, kinds);
  const giants = Array.from({ length: count }, (_, i) => i).filter((i) => kinds[tree[i]].params.species === "worldTree");
  assert.ok(giants.length > 5);
  for (const a of giants) for (const b of giants) if (a < b) assert.ok(Math.hypot(position[a * 3] - position[b * 3], position[a * 3 + 2] - position[b * 3 + 2]) > 60);
  for (const id of GIANTS) for (const budget of Object.values(forest.FOREST_BUDGET)) {
    const built = parts.buildTreeParts(grown[id], budget);
    const { wood } = parts.levelTriangles(built, 0);
    assert.ok(built.cardCount <= budget.cards && wood <= budget.wood[0] * 1.1, `${id}: ${wood} of ${budget.wood[0]}`);
  }
});

test("leafy vines in a forest hang on stems", () => {
  const { skeleton: s, shoots } = grown.worldTree;
  for (const quality of ["low", "medium", "high"]) {
    const { node } = parts.buildTreeParts(grown.worldTree, forest.FOREST_BUDGET[quality]).wood.fine.userData;
    const drawn = new Set(node);
    const top = (i) => (s.hold[s.parent[i]] === 1 && s.next[s.parent[i]] === i ? top(s.parent[i]) : i);
    const vines = new Map();
    for (const i of shoots.node) if (s.hold[i] === 1) vines.set(top(i), false);
    for (const i of drawn) if (s.hold[i] === 1 && vines.has(top(i))) vines.set(top(i), true);
    const stems = [...vines.values()].filter(Boolean).length;
    assert.ok(vines.size > 100 && stems / vines.size > (quality === "low" ? 0.3 : 0.9), `${quality}: ${stems} of ${vines.size}`);
  }
});

test("the longest vines have bones of their own in an animated file", async () => {
  const names = async (id) => {
    const file = await glb.exportTreeGlb(grown[id], { quality: "mobile" });
    const size = new DataView(file).getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, size)));
    const moving = new Set(json.animations[0].channels.map((c) => json.nodes[c.target.node].name));
    return json.skins[0].joints.map((j) => json.nodes[j].name).filter((name) => /^Vine/.test(name) && moving.has(name));
  };
  assert.ok((await names("worldTree")).length >= 8);
  assert.equal((await names("grandSakura")).length, 0);
});
