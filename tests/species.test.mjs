import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, test } from "node:test";
import { createServer } from "vite";

// Leaf and bark textures are painted on a canvas. What they show does not matter here.
const context = new Proxy({}, {
  get: (_, name) => (/^(get|create)ImageData$/.test(String(name)) ? (...a) => { const [w, h] = a.slice(-2); return { data: new Uint8ClampedArray(w * h * 4).fill(255), width: w, height: h }; } : () => ({ addColorStop() {} })),
  set: () => true,
});
globalThis.document = { createElement: () => ({ getContext: () => context }), createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };

const NEW = ["maple", "cherry", "silverBirch", "weepingWillow", "spruce", "palm", "shrub", "boxwood"];
const EVERGREEN = ["spruce", "palm", "boxwood"];

let server;
let core;
let forest;
let parts;
let Forest;
let Tree;
const grown = {};

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  core = await server.ssrLoadModule("/src/core/index.ts");
  forest = await server.ssrLoadModule("/src/core/forest.ts");
  parts = await server.ssrLoadModule("/src/three/forestParts.ts");
  ({ Forest } = await server.ssrLoadModule("/src/three/Forest.ts"));
  ({ Tree } = await server.ssrLoadModule("/src/three/Tree.ts"));
  for (const id of NEW) grown[id] = core.growTree(core.defaultParams(id));
});
after(() => server.close());

/** Fingerprint of everything that growth computes. */
function fingerprint(r) {
  const hash = createHash("sha256").update(JSON.stringify(r.params));
  for (const part of [r.skeleton, r.shoots, r.pastShoots, { heights: r.heights, nodeCounts: r.nodeCounts }]) {
    for (const v of Object.values(part)) if (ArrayBuffer.isView(v)) hash.update(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
  }
  return hash.digest("hex").slice(0, 16);
}

const living = (r) => Array.from({ length: r.skeleton.count }, (_, i) => i).filter((i) => r.skeleton.death[i] === Infinity);
/** Widest living wood from the axis of the tree within a band of its height. */
function widthAt(r, from, to) {
  const { position } = r.skeleton;
  return Math.max(0, ...living(r).filter((i) => position[i * 3 + 1] >= from * r.height && position[i * 3 + 1] <= to * r.height).map((i) => Math.hypot(position[i * 3], position[i * 3 + 2])));
}

test("the first five species keep their shape from one version to the next", () => {
  // Oak, birch and willow as in the first release. Sycamore and pine as of 0.2.0, which gave the sycamore
  // separate boughs and the pine a conical crown.
  const before = {
    sycamore: ["34305ac9dc38c4f9", "112e893daa211121"],
    oak: ["293893f6dae1322b", "18c5ce2ec9a10a9f"],
    pine: ["321f21cd7117de06", "e6700b3ab4b1e03c"],
    birch: ["116a6395e2beb2d6", "a9885ef86f86c6c9"],
    willow: ["0efc82d21cb2ba93", "51371a187590af0c"],
  };
  for (const [id, [old, young]] of Object.entries(before)) {
    const base = core.defaultParams(id);
    assert.equal(fingerprint(core.growTree({ ...base, age: 40, seed: 2 })), old, `${id} at 40`);
    assert.equal(fingerprint(core.growTree({ ...base, age: 12, seed: 5 })), young, `${id} at 12`);
  }
});

test("every preset is offered, repeatable and of a size games can use", () => {
  assert.deepEqual([...core.SPECIES_IDS].sort(), ["sycamore", "oak", "pine", "birch", "willow", ...NEW].sort());
  for (const id of NEW) {
    const r = grown[id];
    assert.equal(r.params.species, id);
    assert.equal(fingerprint(core.growTree(core.defaultParams(id))), fingerprint(r), `${id} repeats`);
    assert.notEqual(fingerprint(core.growTree({ ...core.defaultParams(id), seed: 77 })), fingerprint(r), `${id} listens to the seed`);
    assert.ok(r.shoots.count > 100 && r.shoots.count < 90_000, `${id} has ${r.shoots.count} shoots`);
    for (const list of [r.skeleton.position, r.skeleton.radius, r.shoots.size]) assert.ok(list.every(Number.isFinite), `${id} is finite`);
    for (let i = 1; i < r.skeleton.count; i++) assert.ok(r.skeleton.parent[i] < i && r.skeleton.birth[i] >= r.skeleton.birth[r.skeleton.parent[i]] - 1e-5, `${id} node ${i} follows its parent`);
    // The top of a palm is a frond, and that bends down as it ages.
    const give = id === "palm" ? 1 : 1e-4;
    for (let y = 1; y < r.heights.length; y++) assert.ok(r.heights[y] >= r.heights[y - 1] - give, `${id} shrinks in year ${y}`);
  }
});

test("presets have their own shapes", () => {
  const { spruce, palm, silverBirch, weepingWillow, shrub, boxwood, maple } = grown;
  // A cone: each part is narrower than the one below it.
  const bands = [0.1, 0.35, 0.6, 0.85].map((h) => widthAt(spruce, h, h + 0.12));
  for (let i = 1; i < bands.length; i++) assert.ok(bands[i] < bands[i - 1] * 0.85, `spruce ${bands}`);
  // One bare stem with a crown of fronds.
  const fronds = living(palm).filter((i) => palm.skeleton.order[i] === 1);
  assert.ok(fronds.every((i) => palm.skeleton.position[i * 3 + 1] > palm.height * 0.3) && widthAt(palm, 0.6, 1) > 2);
  assert.ok(living(palm).every((i) => palm.skeleton.order[i] <= 1), "a palm does not branch");
  // A slender tree, and one whose twigs reach almost to the ground.
  assert.ok(widthAt(silverBirch, 0, 1) < silverBirch.height * 0.35);
  const low = Math.min(...Array.from(weepingWillow.shoots.node, (i) => weepingWillow.skeleton.position[i * 3 + 1]));
  assert.ok(low < weepingWillow.height * 0.2, `lowest willow shoot at ${low}`);
  assert.ok(shrub.height < 3.5 && boxwood.height < 1.8 && maple.height > 9);
});

test("a pine is a cone above a bare trunk, and a sycamore has separate boughs", () => {
  const pine = core.growTree(core.defaultParams("pine"));
  const bands = [0.35, 0.55, 0.75, 0.9].map((h) => widthAt(pine, h, h + 0.1));
  for (let i = 1; i < bands.length; i++) assert.ok(bands[i] < bands[i - 1] * 0.9, `pine ${bands}`);
  assert.ok(Math.min(...Array.from(pine.shoots.node, (i) => pine.skeleton.position[i * 3 + 1])) > pine.height * 0.1);

  // How much the reach of the upper crown differs from one direction to the next. It was about 0.1 for a round crown.
  const uneven = (r) => {
    const reach = new Float64Array(24);
    const { position } = r.skeleton;
    for (const i of living(r)) {
      const [x, y, z] = position.subarray(i * 3, i * 3 + 3);
      const side = Math.floor((Math.atan2(z, x) / Math.PI / 2 + 0.5) * 24) % 24;
      if (y > r.height / 2) reach[side] = Math.max(reach[side], Math.hypot(x, z));
    }
    const mean = reach.reduce((a, b) => a + b) / 24;
    return Math.sqrt(reach.reduce((a, b) => a + (b - mean) ** 2, 0) / 24) / mean;
  };
  for (const seed of [1, 2, 3]) {
    const found = uneven(core.growTree({ ...core.defaultParams("sycamore"), seed }));
    assert.ok(found > 0.15 && found < 0.35, `seed ${seed}: ${found}`);
  }
});

test("species that follow their own rules say which parameters they use", () => {
  assert.ok(core.paramApplies("sycamore", "addFork") && core.paramApplies("maple", "addFork"));
  assert.ok(!core.paramApplies("palm", "addFork") && !core.paramApplies("spruce", "turnToLight") && !core.paramApplies("pine", "turnToLight"));
  for (const id of NEW) {
    const base = core.defaultParams(id);
    const print = fingerprint(grown[id]);
    for (const key of Object.keys(core.PARAM_LIMITS)) {
      if (core.paramApplies(id, key)) continue;
      const { min, max } = core.PARAM_LIMITS[key];
      const other = core.growTree({ ...base, [key]: base[key] === max ? min : max });
      assert.equal(fingerprint({ ...other, params: grown[id].params }), print, `${id} ignores ${key}`);
    }
  }
});

test("evergreens keep their leaves and cherries flower before they have any", () => {
  for (const id of core.SPECIES_IDS) assert.equal(core.isEvergreen(id), id === "pine" || EVERGREEN.includes(id), id);
  const traits = { early: 0.5, late: 0.5, hue: 0.5 };
  for (const time of [0, 0.3, 0.8, 0.95]) assert.ok(core.leafStage(time, traits, true).grow === 1);
  const bloom = core.leafStage(0.28, traits, false, true);
  assert.ok(bloom.blossom > 0.9 && bloom.grow < 0.2, JSON.stringify(bloom));
  const may = core.leafStage(0.42, traits, false, true);
  assert.ok(may.blossom === 0 && may.grow === 1);
  assert.equal(core.leafStage(0.28, traits, false).blossom, undefined, "other trees have no flowers");
});

test("a single tree of each preset goes through a year, and only a cherry sheds petals in spring", () => {
  for (const id of NEW) {
    const tree = new Tree(grown[id], { quality: "low" });
    const left = (time) => {
      tree.setYear(time);
      tree.update(1 / 30);
      return tree.getStats().attachedLeaves;
    };
    const full = tree.getStats().attachedLeaves;
    assert.ok(full > 50, `${id} has ${full} leaves`);
    assert.equal(left(0.98), EVERGREEN.includes(id) ? full : 0, `${id} in winter`);
    assert.equal(left(0.45), full, `${id} in summer`);
    left(0.28);
    let air = 0;
    for (let i = 0; i < 60; i++) {
      left(0.3 + i * 0.0004);
      air = Math.max(air, tree.getStats().fallingLeaves);
    }
    assert.equal(air > 0, id === "cherry", `${id} has ${air} petals in the air`);
    tree.setYear(null);
    tree.dispose();
  }
});

test("forests are built from every preset within the budget", () => {
  const budget = forest.FOREST_BUDGET.low;
  for (const id of NEW) {
    const built = parts.buildTreeParts(grown[id], budget);
    assert.ok(built.cardCount > 20 && built.cardCount <= budget.cards, `${id} has ${built.cardCount} cards`);
    for (const g of [built.cards, built.wood.fine, built.wood.coarse]) for (const a of Object.values(g.attributes)) assert.ok(Array.from(a.array).every(Number.isFinite), id);
    const cards = [0, 1, 2].map((level) => parts.levelTriangles(built, level).cards);
    if (id === "palm") assert.ok(cards[0] === cards[2], "half a frond would look broken");
    else assert.ok(cards[2] < cards[0] * 0.3, id);
  }
  const grove = new Forest({ species: NEW, variants: NEW.length, count: 40, quality: "mobile" });
  const has = (form, name) => name in form.materials.card.defines;
  for (const form of grove.forms) {
    const id = form.result.params.species;
    assert.equal(has(form, "CF_BLOSSOM"), id === "cherry", id);
    assert.equal(has(form, "CF_WHOLE"), id === "palm", id);
  }
  grove.setYear(0.28);
  for (const form of grove.forms) assert.equal(has(form, "CF_YEAR"), !EVERGREEN.includes(form.result.params.species), form.result.params.species);
  grove.dispose();
});

test("forests grow the presets near their best age, and bushes stand closer", () => {
  const ages = (species) => forest.forestTrees({ species, variants: 3 }).map((t) => t.params.age);
  assert.ok(ages("shrub").every((age) => age >= 5 && age <= 10));
  assert.deepEqual([Math.min(...ages("sycamore")), Math.max(...ages("sycamore"))], [20, 34]);
  const reach = (species) => Math.max(...forest.scatterForest({ species, count: 100 }, [{ weight: 1 }]).position.map(Math.abs));
  assert.ok(reach("shrub") < reach("oak") * 0.5);
});

test("changing the species uses its own age unless one was chosen", () => {
  const from = { ...core.defaultParams("sycamore"), seed: 7 };
  const shrub = core.applySpecies(from, "shrub");
  assert.deepEqual([shrub.age, shrub.seed], [core.defaultParams("shrub").age, 7]);
  assert.equal(core.applySpecies(shrub, "oak").age, 40);
  assert.equal(core.applySpecies({ ...from, age: 22 }, "cherry").age, 22);
});

test("painted bark is exported as images, with dark twigs", async () => {
  const { buildExportScene } = await server.ssrLoadModule("/src/io/glb.ts");
  const { speciesBark } = await server.ssrLoadModule("/src/three/textures.ts");
  for (const id of ["cherry", "silverBirch", "palm"]) {
    const wood = buildExportScene(grown[id], speciesBark(id)).getObjectByName("Wood");
    const { normalMap } = wood.material;
    assert.ok(normalMap && !normalMap.isDataTexture, `${id} has a normal map the exporter cannot draw`);
    const { color } = wood.geometry.attributes;
    assert.ok(color.array.every((v) => v >= 0 && v <= 1), id);
    if (id === "silverBirch") assert.ok(color.getX(0) > 0.95 && color.array.some((v) => v < 0.4), "white trunk, dark twigs");
  }
});
