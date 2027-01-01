import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { act, advance, createRoot, extend } from "@react-three/fiber";
import { createElement as h, createRef, StrictMode } from "react";
import * as THREE from "three";
import { createServer } from "vite";

// Leaf textures are painted on a canvas. What they show does not matter here.
const context = new Proxy({}, {
  get: (_, name) => (name === "getImageData" ? (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => ({ addColorStop() {} })),
  set: () => true,
});
globalThis.document = { createElement: () => ({ getContext: () => context }) };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE);

let server;
let lib;
let Tree;
let Forest;
let Weather;
let useWeather;
const bark = { map: new THREE.Texture() };
const small = { quality: "mobile", age: 6, bark };
const grove = { quality: "mobile", variants: 1, species: [{ species: "birch", age: 6 }], bark };

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  lib = await server.ssrLoadModule("/src/index.ts");
  ({ Tree, Forest, Weather, useWeather } = await server.ssrLoadModule("/src/r3f/index.ts"));
});
after(() => server.close());

/** A scene without a graphics card. `frame` runs one frame. */
async function stage(strict = false) {
  const canvas = { width: 300, height: 200, style: {}, addEventListener() {}, removeEventListener() {} };
  const gl = { domElement: canvas, shadowMap: {}, xr: { addEventListener() {}, removeEventListener() {} }, render() {}, setPixelRatio() {}, setSize() {}, dispose() {}, renderLists: { dispose() {} }, forceContextLoss() {} };
  const root = createRoot(canvas);
  await root.configure({ gl: () => gl, frameloop: "never", size: { width: 300, height: 200, top: 0, left: 0 } });
  let store;
  let now = 0;
  return {
    show: (...items) => act(async () => (store = root.render(strict ? h(StrictMode, null, ...items) : items))),
    frame: () => act(async () => advance((now += 1 / 30))),
    get scene() {
      return store.getState().scene;
    },
    close: () => act(async () => root.unmount()),
  };
}
const count = (scene, name) => {
  let n = 0;
  scene.traverse((item) => (n += item.name === name ? 1 : 0));
  return n;
};
/** Record calls of a method on every instance of a class. */
function spy(type, method) {
  const calls = [];
  const real = type.prototype[method];
  type.prototype[method] = function (...args) {
    calls.push([this, ...args]);
    return real.apply(this, args);
  };
  calls.restore = () => (type.prototype[method] = real);
  return calls;
}

test("a tree grows once, follows its props and is freed in the end", async () => {
  const s = await stage();
  const ref = createRef();
  await s.show(h(Tree, { key: 1, ref, ...small, position: [3, 0, 1], wind: 7 }));
  const tree = ref.current;
  assert.ok(tree instanceof lib.Tree);
  assert.equal(tree.result.age, 6);
  assert.deepEqual(tree.object.parent.position.toArray(), [3, 0, 1]);
  assert.equal(tree.currentWindSpeed(), 7);

  const updates = spy(lib.Tree, "update");
  await s.frame();
  assert.equal(updates.length, 1);
  updates.restore();

  await s.show(h(Tree, { key: 1, ref, ...small, wind: { strength: 2, direction: [0, 0, 1] }, year: 0.5, display: "skeleton" }));
  assert.equal(ref.current, tree);
  assert.equal(tree.currentWindSpeed(), 2);
  assert.deepEqual(tree.windDirection.toArray(), [0, 0, 1]);
  assert.equal(tree.getYear(), 0.5);

  await s.show(h(Tree, { key: 1, ref, ...small, playYear: 10 }));
  assert.ok(tree.isYearPlaying);
  await s.show(h(Tree, { key: 1, ref, ...small, playYear: 0 }));
  assert.ok(!tree.isYearPlaying && tree.getYear() !== null);
  await s.show(h(Tree, { key: 1, ref, ...small }));
  assert.equal(tree.getYear(), null);
  assert.equal(tree.currentWindSpeed(), 3.2);

  await s.show(h(Tree, { key: 1, ref, ...small, quality: "low" }));
  assert.notEqual(ref.current, tree);
  assert.equal(ref.current.result, tree.result);
  assert.equal(tree.object.parent, null);
  await s.show(h(Tree, { key: 1, ref, ...small, age: 7 }));
  assert.equal(ref.current.result.age, 7);

  const last = ref.current;
  const freed = spy(lib.Tree, "dispose");
  await s.show();
  assert.deepEqual(freed.map(([it]) => it), [last]);
  freed.restore();
  await s.close();
});

test("settings made through the ref survive a render that does not mention them", async () => {
  const s = await stage();
  const ref = createRef();
  await s.show(h(Tree, { key: 1, ref, ...small }));
  ref.current.setWind({ strength: 9 });
  ref.current.setYear(0.8);
  await s.show(h(Tree, { key: 1, ref, ...small, position: [1, 0, 0] }));
  assert.equal(ref.current.currentWindSpeed(), 9);
  assert.equal(ref.current.getYear(), 0.8);
  await s.close();
});

test("a grown tree can be handed in", async () => {
  const s = await stage();
  const ref = createRef();
  const result = lib.growTree({ ...lib.defaultParams("oak"), age: 5 });
  await s.show(h(Tree, { key: 1, ref, result, quality: "mobile", bark }));
  assert.equal(ref.current.result, result);
  await s.close();
});

test("strict mode leaves exactly one living tree, forest and weather, and the ground reacts", async () => {
  const s = await stage(true);
  const [tree, forest, weather, ground] = [createRef(), createRef(), createRef(), createRef()];
  const freed = [spy(lib.Tree, "dispose"), spy(lib.Forest, "dispose"), spy(lib.Weather, "dispose")];
  await s.show(h(Weather, { key: 1, ref: weather, ground, rain: 1, quality: "mobile" }, h(Tree, { ref: tree, ...small }), h(Forest, { ref: forest, count: 5, ...grove })), h("mesh", { key: 2, ref: ground }, h("meshStandardMaterial")));
  for (const [i, ref] of [tree, forest, weather].entries()) assert.ok(freed[i].every(([it]) => it !== ref.current));
  assert.equal(count(s.scene, "CanopyForgeForest"), 1);
  assert.equal(count(s.scene, "CanopyForgeWeather"), 1);
  for (let i = 0; i < 30; i++) await s.frame();
  assert.ok(weather.current.state.rain > 0.3);
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "" };
  ground.current.material.onBeforeCompile(shader, null);
  assert.equal(shader.uniforms.uGround.value.w, weather.current.state.rain);
  await s.close();
  for (const calls of freed) calls.restore();
});

test("the weather acts on what is inside it, before the plants move", async () => {
  const s = await stage();
  const ref = createRef();
  const weather = createRef();
  let seen;
  const Probe = () => ((seen = useWeather()), null);
  const order = [];
  const calls = [[lib.Weather, "update"], [lib.Tree, "update"], [lib.Weather, "renderReflections"]].map(([type, method]) => {
    const real = type.prototype[method];
    type.prototype[method] = function (...args) {
      order.push(`${type.name}.${method}`);
      return real.apply(this, args);
    };
    return () => (type.prototype[method] = real);
  });
  const scene = (children, props = {}) => h(Weather, { key: 1, ref: weather, snow: 1, temperature: -5, pace: 30, quality: "mobile", ...props }, h(Probe), children);
  await s.show(scene(h(Tree, { ref, ...small })));
  assert.equal(seen, weather.current);
  for (let i = 0; i < 90; i++) await s.frame();
  assert.deepEqual(order.slice(-3), ["Weather.update", "Tree.update", "Weather.renderReflections"]);
  assert.ok(ref.current.snowLoad > 0.05);
  calls.forEach((restore) => restore());

  await s.show(scene(null, { snow: undefined, temperature: undefined, pace: undefined }));
  assert.equal(weather.current.options.snow, 0);
  assert.equal(weather.current.options.temperature, 4);
  await s.frame();
  await s.close();
});

test("a forest is placed again without growing, and its sun can be turned", async () => {
  const s = await stage();
  const ref = createRef();
  const sun = createRef();
  const light = (position) => h("directionalLight", { key: 2, ref: sun, position });
  await s.show(h(Forest, { key: 1, ref, count: 6, ...grove, sun }), light([10, 20, 0]));
  const forest = ref.current;
  assert.equal(forest.placement.count, 6);
  await s.frame();
  const direction = () => sun.current.position.clone().sub(sun.current.target.position).normalize();
  assert.ok(direction().distanceTo(new THREE.Vector3(10, 20, 0).normalize()) < 1e-6);

  await s.show(h(Forest, { key: 1, ref, count: 9, ...grove, sun, year: 0.8 }), light([0, 20, 20]));
  assert.equal(ref.current, forest);
  assert.equal(forest.placement.count, 9);
  assert.equal(forest.getYear(), 0.8);
  await s.frame();
  await s.frame();
  assert.ok(direction().distanceTo(new THREE.Vector3(0, 1, 1).normalize()) < 1e-6);

  await s.show(h(Forest, { key: 1, ref, count: 9, ...grove, species: "shrub", sun }), light([0, 20, 20]));
  assert.notEqual(ref.current, forest);
  assert.equal(ref.current.results[0].params.species, "shrub");
  await s.close();
});

test("a ground can be handed from one weather to the next", () => {
  const material = new THREE.MeshStandardMaterial();
  const plain = material.customProgramCacheKey();
  const first = lib.createWeather({ quality: "mobile" });
  first.addGround(material);
  const key = material.customProgramCacheKey();
  assert.notEqual(key, plain);
  first.dispose();
  assert.equal(material.customProgramCacheKey(), plain);
  assert.ok(!("CF_GROUND" in material.defines));
  const second = lib.createWeather({ quality: "mobile" });
  second.addGround(material);
  assert.ok("CF_GROUND" in material.defines);
  assert.notEqual(material.customProgramCacheKey(), key);
  second.dispose();
});
