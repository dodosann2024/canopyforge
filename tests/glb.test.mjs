import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createServer } from "vite";

const validator = createRequire(import.meta.url)("gltf-validator");

// Leaf pictures are drawn on a canvas. Leaves that fill the whole picture are enough here.
const context = new Proxy({}, {
  get: (_, name) => (name === "getImageData" ? (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) : () => ({ addColorStop() {} })),
  set: () => true,
});
globalThis.document = { createElement: () => ({ getContext: () => context }) };

let server;
let core;
let glb;
const grown = {};
const small = { quality: "mobile" };
const grow = (species) => (grown[species] ??= core.growTree(core.defaultParams(species)));

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  core = await server.ssrLoadModule("/src/core/index.ts");
  glb = await server.ssrLoadModule("/src/glb/index.ts");
});
after(() => server.close());

/** JSON part of the file and a way to read its numbers. */
function open(file) {
  const view = new DataView(file);
  const length = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, length)));
  const kinds = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const sizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const read = (i) => {
    const a = json.accessors[i];
    return new kinds[a.componentType](file, 28 + length + json.bufferViews[a.bufferView].byteOffset, a.count * sizes[a.type]);
  };
  return { json, read };
}

async function load(file) {
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} });
  try {
    return await new GLTFLoader().parseAsync(file.slice(0), "");
  } finally {
    delete globalThis.createImageBitmap;
    delete globalThis.self;
  }
}

test("files of every species pass the Khronos validator", async () => {
  for (const species of Object.keys(core.SPECIES)) {
    const file = await glb.exportTreeGlb(grow(species), { ...small, growth: true, variants: glb.SEASONS });
    const { issues, info } = await validator.validateBytes(new Uint8Array(file), { maxIssues: 50 });
    assert.deepEqual(issues.messages.filter((m) => m.severity < 2), [], species);
    assert.equal(info.maxInfluences, 4);
    assert.equal(info.animationCount, 2);
  }
});

test("GLTFLoader reads the skeleton, both clips and the leaf targets", async () => {
  const gltf = await load(await glb.exportTreeGlb(grow("cherry"), { ...small, growth: { seconds: 5 } }));
  assert.deepEqual(gltf.animations.map((a) => [a.name, Math.round(a.duration * 100) / 100]), [["Sway", 6], ["Grow", 5]]);
  const meshes = ["Wood", "Leaves"].map((name) => gltf.scene.getObjectByName(name));
  for (const mesh of meshes) assert.ok(mesh.isSkinnedMesh);
  assert.ok(meshes[0].skeleton.bones.length > 20 && meshes[0].skeleton.bones.length <= 48);
  assert.equal(meshes[1].geometry.morphAttributes.position.length, 2);
  assert.ok(gltf.scene.getObjectByName("Trunk1").isBone);

  // At rest the bones change nothing, and the tree is as tall as it was grown.
  gltf.scene.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  const top = (mesh) => {
    let high = 0;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) high = Math.max(high, mesh.getVertexPosition(i, p).y);
    return high;
  };
  const { height } = grow("cherry");
  assert.ok(Math.abs(top(meshes[0]) - height) < height * 0.06);

  const mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(gltf.animations[1]).play();
  mixer.setTime(1);
  gltf.scene.updateMatrixWorld(true);
  assert.ok(top(meshes[0]) < height * 0.5, "a young tree is small");
});

test("the wind loop ends as it began and leans downwind", async () => {
  const { json, read } = open(await glb.exportTreeGlb(grow("cherry"), { ...small, sway: { strength: 9, direction: [0, 1], seconds: 4 } }));
  const [clip] = json.animations;
  assert.equal(json.animations.length, 1);
  let moved = 0;
  for (const { sampler, target } of clip.channels) {
    const values = read(clip.samplers[sampler].output);
    const size = target.path === "rotation" ? 4 : 2;
    const frames = values.length / size;
    assert.equal(read(clip.samplers[sampler].input).at(-1), 4);
    let largest = 0;
    for (let f = 1; f < frames; f++) largest = Math.max(largest, Math.hypot(...Array.from({ length: size }, (_, c) => values[f * size + c] - values[f * size - size + c])));
    const seam = Math.hypot(...Array.from({ length: size }, (_, c) => values[c] - values[(frames - 1) * size + c]));
    assert.ok(seam <= 1e-5, `${target.path} jumps by ${seam}`);
    if (largest > 1e-4) moved++;
    for (let f = 0; f < frames && size === 4; f++) assert.ok(Math.abs(Math.hypot(...values.subarray(f * 4, f * 4 + 4)) - 1) < 1e-5);
  }
  assert.ok(moved > 20);
  // Wind toward +z turns upright wood around +x.
  const trunk = json.nodes.findIndex((n) => n.name === "Trunk2");
  const turn = read(clip.samplers[clip.channels.find((c) => c.target.node === trunk).sampler].output);
  let lean = 0;
  for (let i = 0; i < turn.length; i += 4) lean += turn[i];
  assert.ok(lean > 0);
});

test("the shares of every vertex add up, and bones come after their parents", async () => {
  const { json, read } = open(await glb.exportTreeGlb(grow("maple"), { ...small, bones: 9999, sway: false }));
  assert.equal(json.animations, undefined);
  assert.ok(json.skins[0].joints.length <= 255);
  for (const mesh of json.meshes) {
    const weights = read(mesh.primitives[0].attributes.WEIGHTS_0);
    const joints = read(mesh.primitives[0].attributes.JOINTS_0);
    for (let i = 0; i < weights.length; i += 4) assert.equal(weights[i] + weights[i + 1] + weights[i + 2] + weights[i + 3], 255);
    assert.ok(joints.every((j) => j < json.skins[0].joints.length));
    assert.equal(mesh.primitives[0].targets, undefined);
  }
  for (const [i, node] of json.nodes.entries()) for (const child of node.children ?? []) assert.ok(child > i);
});

test("growth follows the recorded heights", async () => {
  const result = grow("sycamore");
  const { json, read } = open(await glb.exportTreeGlb(result, { ...small, sway: false, growth: { seconds: 4 } }));
  const [clip] = json.animations;
  const trunk = json.nodes.findIndex((n) => n.name === "Root");
  const sampler = clip.samplers[clip.channels.find((c) => c.target.node === trunk).sampler];
  const [times, scale] = [read(sampler.input), read(sampler.output)];
  times.forEach((t, f) => {
    const year = (t / 4) * result.age;
    const low = Math.floor(year);
    const tall = result.heights[low] + ((result.heights[low + 1] ?? result.heights[low]) - result.heights[low]) * (year - low);
    assert.ok(Math.abs(scale[f * 3 + 1] - Math.max(0.01, tall / result.height)) < 0.01);
  });
  assert.deepEqual([...scale.slice(-3)], [1, 1, 1]);
});

test("seasons come as variants, and bare trees have no leaves", async () => {
  const names = (json) => json.materials.map((m) => m.name);
  const winter = open(await glb.exportTreeGlb(grow("maple"), { ...small, sway: false, year: 0.95 })).json;
  assert.deepEqual(names(winter), ["Bark"]);
  assert.equal(winter.meshes.length, 1);
  const spruce = open(await glb.exportTreeGlb(grow("spruce"), { ...small, sway: false, year: 0.95 })).json;
  assert.deepEqual(names(spruce), ["Bark", "Leaves"]);
  const evergreen = open(await glb.exportTreeGlb(grow("spruce"), { ...small, sway: false, variants: glb.SEASONS })).json;
  assert.equal(evergreen.images.length, spruce.images.length, "one picture serves all seasons");

  const { json } = open(await glb.exportTreeGlb(grow("maple"), { ...small, sway: false, variants: { autumn: 0.79, bare: 0.95 } }));
  assert.deepEqual(json.extensions.KHR_materials_variants.variants.map((v) => v.name), ["autumn", "bare"]);
  assert.deepEqual(names(json), ["Bark", "Leaves", "Leaves autumn", "Leaves bare"]);
  const { mappings } = json.meshes[1].primitives[0].extensions.KHR_materials_variants;
  assert.deepEqual(mappings, [{ material: 2, variants: [0] }, { material: 3, variants: [1] }]);
});

test("the same tree gives the same file", async () => {
  const [a, b] = [await glb.exportTreeGlb(grow("shrub"), small), await glb.exportTreeGlb(grow("shrub"), small)];
  assert.deepEqual(new Uint8Array(a), new Uint8Array(b));
});
