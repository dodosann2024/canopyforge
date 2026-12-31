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
let season;
let Debris;
let Tree;
let Weather;
let hero;

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: "custom", optimizeDeps: { noDiscovery: true } });
  core = await server.ssrLoadModule("/src/core/index.ts");
  season = await server.ssrLoadModule("/src/core/season.ts");
  ({ Debris } = await server.ssrLoadModule("/src/core/debris.ts"));
  ({ Tree } = await server.ssrLoadModule("/src/three/Tree.ts"));
  ({ Weather } = await server.ssrLoadModule("/src/three/weather.ts"));
  hero = core.growTree(core.defaultParams("sycamore"));
});
after(() => server.close());

const plant = (quality = "mobile") => Tree.fromResult(hero, { quality, bark: { map: new THREE.Texture() } });
const leafMeshes = (tree) => tree.object.children.filter((mesh) => mesh.geometry?.attributes.iLife && mesh.visible);
const attachedBits = (tree) => {
  let n = 0;
  for (const mesh of tree.foliage) for (let i = 2; i < mesh.life.array.length; i += 4) for (let b = mesh.life.array[i]; b > 0; b = Math.floor(b / 2)) n += b % 2;
  return n;
};
const run = (tree, seconds, each = () => {}) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    each(t);
    tree.update(1 / 30);
  }
};

test("every leaf goes through its year in order, each at its own time", () => {
  const drops = [];
  for (let i = 0; i < 400; i++) {
    const traits = core.leafTraits((i * 0.377) % 1, i % 9, (i * 0.61) % 1, i % 7, i % 11, i % 5);
    let last = core.leafStage(0, traits);
    assert.deepEqual(last, { bud: 0, grow: 0, turn: 0, dry: 0 });
    for (let t = 0.01; t <= 1; t += 0.01) {
      const now = core.leafStage(t, traits);
      for (const key of ["bud", "grow", "turn", "dry"]) assert.ok(now[key] >= last[key] && now[key] <= 1);
      if (now.grow > 0) assert.equal(now.bud, 1);
      if (now.turn > 0) assert.equal(now.grow, 1);
      last = now;
    }
    assert.deepEqual(core.leafStage(0.5, traits), { bud: 1, grow: 1, turn: 0, dry: 0 });
    const drop = core.leafDropTime(traits);
    assert.ok(core.leafStage(drop, traits).turn > 0.95, "a leaf fell while still green");
    assert.ok(drop <= season.BARE_FROM + 1e-9);
    drops.push(drop);
  }
  assert.ok(Math.max(...drops) - Math.min(...drops) > 0.09, "all leaves fall at once");
  assert.equal(core.leafStage(0.95, core.leafTraits(0.3, 1, 1, 0, 0, 0), true).turn, 0);
});

test("the calendar and the climate follow the year", () => {
  assert.deepEqual(core.yearDate(0), { month: 1, day: 1 });
  assert.deepEqual(core.yearDate(0.5), { month: 7, day: 2 });
  assert.deepEqual(core.yearDate(0.9999), { month: 12, day: 31 });
  assert.ok(core.seasonTemperature(0.04) < 0 && core.seasonTemperature(0.54) > 20);
  assert.equal(core.foliageShare(0.05), 0);
  assert.equal(core.foliageShare(0.5), 1);
  assert.equal(core.foliageShare(0.98), 0);
  for (let t = 0; t < 1; t += 0.005) {
    const { rain, snow } = core.seasonWeather(t);
    assert.ok(rain * snow === 0, "rain and snow at once");
    if (snow > 0) assert.ok(core.seasonTemperature(t) < 5, `snow at ${core.seasonTemperature(t)} degrees`);
  }
});

test("ground gets wet, floods and dries; snow builds up and melts", () => {
  const weather = new core.WeatherModel();
  assert.ok(weather.idle);
  const pass = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 30) weather.step(1 / 30);
    return { ...weather.state };
  };
  weather.set({ rain: 0.15 });
  const drizzle = pass(40);
  assert.equal(drizzle.puddles, 0);
  weather.set({ rain: 1 });
  const downpour = pass(40);
  assert.ok(downpour.wet > 0.95 && downpour.wet > drizzle.wet && downpour.puddles > 0.6 && downpour.overcast > drizzle.overcast);
  weather.set({ rain: 0 });
  const soon = pass(5);
  assert.ok(soon.wet > 0.5 && soon.rain < 0.1, "everything dried at once");
  pass(200);
  assert.ok(weather.idle);

  weather.set({ snow: 0.8, temperature: -3 });
  assert.ok(pass(10).snowCover < 0.5);
  assert.ok(pass(40).snowCover > 0.95);
  weather.set({ snow: 0, temperature: 10 });
  assert.ok(pass(3).snowCover > 0.6);
  pass(200);
  assert.ok(weather.idle);
});

test("loose leaves flutter down, go with the wind, and gusts pick them up again", () => {
  const make = () => {
    const flight = new core.LeafFlight({ air: 200, ground: 400, seed: 3 });
    for (let i = 0; i < 100; i++) assert.ok(flight.release({ x: 0, y: 8, z: 0, size: 0.13, curl: 0.3, colour: [1, 1, 1] }) >= 0);
    return flight;
  };
  const mean = (flight, axis) => {
    let sum = 0;
    let n = 0;
    for (let i = 0; i < flight.capacity; i++) if (flight.state[i] > 0) {
      sum += flight.position[i * 3 + axis];
      n++;
    }
    return sum / n;
  };
  const still = make();
  for (let t = 0; t < 2; t += 1 / 60) still.step(1 / 60, 1, 0, 0);
  // A stone would have fallen 20 m.
  assert.ok(mean(still, 1) > 3 && mean(still, 1) < 7.5, `height ${mean(still, 1)}`);
  for (let t = 0; t < 20; t += 1 / 60) still.step(1 / 60, 1, 0, 0);
  assert.equal(still.airborne, 0);
  assert.equal(still.settled, 100);
  const spread = new Set(Array.from({ length: still.capacity }, (_, i) => still.state[i] && still.position[i * 3].toFixed(2)));
  assert.ok(spread.size > 40, "leaves fell in one line");
  assert.ok(Math.abs(mean(still, 0)) < 0.5);

  const breezy = make();
  for (let t = 0; t < 20; t += 1 / 60) breezy.step(1 / 60, 1, 0, 4);
  assert.ok(mean(breezy, 0) > 4);

  const before = still.settled;
  for (let t = 0; t < 2; t += 1 / 60) still.step(1 / 60, 1, 0, 16);
  assert.ok(still.airborne > 5 && still.settled < before, "the gust left every leaf lying");
  assert.ok(still.position.every(Number.isFinite) && still.turn.every(Number.isFinite));

  // Wet leaves stick.
  const wet = make();
  for (let t = 0; t < 20; t += 1 / 60) wet.step(1 / 60, 1, 0, 0);
  for (let t = 0; t < 2; t += 1 / 60) wet.step(1 / 60, 1, 0, 16, 1);
  assert.equal(wet.airborne, 0);
});

test("loose leaves stay within their limits", () => {
  const flight = new core.LeafFlight({ air: 20, ground: 30, seed: 3 });
  const leaf = { x: 0, y: 1, z: 0, size: 0.1, curl: 0, colour: [1, 1, 1] };
  for (let i = 0; i < 300; i++) {
    flight.release(leaf);
    flight.lay(leaf);
    flight.step(0.1, 1, 0, 12);
    assert.ok(flight.airborne <= 20 && flight.settled <= 30);
    assert.equal(flight.state.filter((s) => s === 1).length, flight.airborne);
    assert.equal(flight.state.filter((s) => s === 2).length, flight.settled);
  }
  flight.decay(1000);
  assert.equal(flight.settled, 0);
});

test("snow loads the branches, gusts shake it off, and they spring back", () => {
  const rig = core.buildWindRig(hero, 300);
  const sway = new core.SwaySolver(rig);
  const cover = new core.BranchCover(rig, 1);
  sway.weight = cover.weight;
  sway.droop = cover.droop;
  sway.foliage = 0.3;
  const weather = new core.WeatherModel();
  weather.set({ snow: 0.9, temperature: -3 });
  const pass = (seconds, wind) => {
    let slides = 0;
    for (let t = 0; t < seconds; t += 1 / 30) {
      weather.step(1 / 30);
      sway.step(1 / 30, wind);
      cover.step(1 / 30, weather.state, sway, 0);
      slides += cover.slides.length;
    }
    return slides;
  };
  const tips = () => {
    let y = 0;
    for (let i = 0; i < rig.nodeJoint.length; i += 97) y += sway.pointAt(rig.nodeJoint[i], rig.nodeTwig[i], ...hero.skeleton.position.subarray(i * 3, i * 3 + 3))[1];
    return y / Math.ceil(rig.nodeJoint.length / 97);
  };
  const bare = tips();
  pass(8, 1);
  const early = cover.mean;
  const quiet = pass(30, 1);
  assert.ok(early > 0.05 && early < 0.5 && cover.mean > 0.75, `load ${early} then ${cover.mean}`);
  const loaded = tips();
  assert.ok(loaded < bare - 0.05, `loaded branches sank only ${bare - loaded} m`);
  weather.set({ snow: 0 });
  const shaken = pass(4, 15);
  assert.ok(shaken > 20 && shaken > quiet * 3, `${quiet} slides in calm air, ${shaken} in a gust`);
  assert.ok(cover.mean < 0.5);
  pass(6, 1);
  assert.ok(tips() > loaded + 0.03, "branches did not spring back");
  weather.set({ temperature: 10 });
  pass(60, 1);
  assert.ok(cover.mean < 0.01);
});

test("without a load the sway solver gives the same result as before", () => {
  const rig = core.buildWindRig(hero, 300);
  const plain = new core.SwaySolver(rig);
  const idle = new core.SwaySolver(rig);
  idle.weight = new Float32Array(rig.jointCount);
  idle.droop = new Float32Array(rig.jointCount);
  for (let t = 0; t < 4; t += 1 / 30) {
    plain.step(1 / 30, 9);
    idle.step(1 / 30, 9);
  }
  assert.deepEqual(idle.current, plain.current);
  assert.deepEqual(idle.pointAt(5, 3, 1, 2, 3), plain.pointAt(5, 3, 1, 2, 3));
});

test("snow dust hangs in the air while clumps drop", () => {
  const clump = new Debris("clump", 4);
  const puff = new Debris("puff", 4);
  for (const pool of [clump, puff]) for (let i = 0; i < 6; i++) assert.equal(pool.add(0, 6, 0, 0.05), i < 4);
  let hits = 0;
  for (let t = 0; t < 1.5; t += 1 / 30) {
    clump.step(1 / 30, 1, 0, 3);
    puff.step(1 / 30, 1, 0, 3);
    hits += clump.hits.length / 4;
  }
  assert.equal(hits, 4);
  assert.equal(clump.count, 0);
  assert.ok(puff.count === 4 && puff.position[1] > 4 && puff.size[0] > 0.1 && puff.position[0] > 0.5);
});

test("effects cost nothing until they are used", () => {
  const tree = plant();
  const children = tree.object.children.length;
  run(tree, 0.2);
  assert.equal(tree.getYear(), null);
  assert.equal(tree.object.children.length, children);
  for (const mesh of tree.object.children) assert.ok(!("CF_YEAR" in (mesh.material.defines ?? {})) && !("CF_WEATHER" in (mesh.material.defines ?? {})));
  const weather = new Weather({ quality: "mobile" });
  weather.add(tree);
  weather.update(0.1, new THREE.PerspectiveCamera());
  assert.ok(weather.idle);
  assert.equal(tree.object.children.length, children);
  tree.dispose();
});

test("the tree loses its leaves through autumn and gets them back in spring", () => {
  const tree = plant();
  const all = tree.getStats().attachedLeaves;
  tree.setWind({ strength: 3 });
  tree.setYear(0.6);
  run(tree, 0.2);
  assert.equal(tree.getStats().attachedLeaves, all);
  assert.ok(leafMeshes(tree)[0].material.defines.CF_YEAR !== undefined);

  tree.setYear(0.78);
  tree.update(1 / 30);
  let last = tree.getStats().attachedLeaves;
  assert.ok(last < all && last > all * 0.2);
  let seen = 0;
  for (let i = 0; i < 120; i++) {
    tree.setYear(0.78 + i * 0.0004);
    tree.update(1 / 30);
    const { attachedLeaves, fallingLeaves } = tree.getStats();
    assert.ok(attachedLeaves <= last, "a leaf went back on the tree");
    last = attachedLeaves;
    seen = Math.max(seen, fallingLeaves);
  }
  assert.equal(attachedBits(tree), last);
  assert.ok(seen > 30, `only ${seen} leaves in the air`);
  assert.ok(seen <= core.EFFECT_BUDGET.mobile.airLeaves);

  tree.setYear(0.97);
  tree.update(1 / 30);
  assert.equal(tree.getStats().attachedLeaves, 0);
  assert.equal(attachedBits(tree), 0);
  // Bare trees still draw their finest twigs.
  assert.ok(leafMeshes(tree).every((mesh) => mesh.geometry.drawRange.start === 0 && mesh.geometry.drawRange.count > 0));

  // Scrub back, then on through New Year.
  tree.setYear(0.7);
  tree.update(1 / 30);
  assert.ok(tree.getStats().attachedLeaves > all * 0.95);
  tree.setYear(0.999);
  tree.update(1 / 30);
  tree.setYear(1.001);
  tree.update(1 / 30);
  assert.ok(Math.abs(tree.getYear() - 0.001) < 1e-6);
  tree.setYear(0.3);
  tree.update(1 / 30);
  assert.equal(attachedBits(tree), all);

  tree.setYear(null);
  tree.update(1 / 30);
  assert.equal(tree.getYear(), null);
  assert.equal(tree.getStats().attachedLeaves, all);
  assert.ok(leafMeshes(tree)[0].material.defines?.CF_YEAR === undefined);
  tree.dispose();
});

test("a year plays by itself, loops or stops at the end", () => {
  const tree = plant();
  tree.playYear(10, { from: 0.5 });
  run(tree, 2);
  assert.ok(Math.abs(tree.getYear() - 0.7) < 0.01);
  tree.pauseYear();
  run(tree, 1);
  assert.ok(Math.abs(tree.getYear() - 0.7) < 0.01 && !tree.isYearPlaying);
  tree.playYear(2, { from: 0.9 });
  run(tree, 0.5);
  assert.ok(tree.getYear() < 0.3 && tree.isYearPlaying);
  tree.playYear(2, { from: 0.9, loop: false });
  run(tree, 1);
  assert.ok(tree.getYear() > 0.99 && !tree.isYearPlaying);
  tree.dispose();
});

test("wind brings leaves down ahead of time", () => {
  const drop = (strength) => {
    const tree = plant();
    tree.setWind({ strength });
    tree.setYear(0.78);
    run(tree, 6);
    const { attachedLeaves } = tree.getStats();
    tree.dispose();
    return attachedLeaves;
  };
  assert.ok(drop(13) < drop(2) * 0.9);
});

test("pines keep their needles all year", () => {
  const pine = Tree.create({ species: "pine", age: 6, quality: "low", bark: { map: new THREE.Texture() } });
  const all = pine.getStats().attachedLeaves;
  pine.setYear(0.95);
  run(pine, 0.2);
  assert.equal(pine.getStats().attachedLeaves, all);
  pine.dispose();
});

test("weather acts on its trees and lets go once it has cleared up", () => {
  const tree = plant();
  const camera = new THREE.PerspectiveCamera();
  const weather = new Weather({ quality: "mobile", snow: 1, temperature: -4, pace: 4 });
  weather.add(tree);
  const ground = new THREE.MeshLambertMaterial();
  weather.addGround(ground);
  assert.ok("CF_GROUND" in ground.defines);
  const pass = (seconds, strength) => {
    tree.setWind({ strength });
    let clumps = 0;
    for (let t = 0; t < seconds; t += 1 / 30) {
      weather.update(1 / 30, camera);
      tree.update(1 / 30);
      const mesh = tree.object.getObjectByName("SnowClumps");
      clumps = Math.max(clumps, mesh?.visible ? mesh.geometry.instanceCount : 0);
    }
    return clumps;
  };
  pass(10, 1);
  assert.ok(tree.snowLoad > 0.6 && weather.state.snowCover > 0.8);
  assert.ok(weather.object.getObjectByName("Snowfall").geometry.instanceCount <= core.EFFECT_BUDGET.mobile.flakes);
  const clumps = pass(3, 16);
  assert.ok(clumps > 10 && clumps <= core.EFFECT_BUDGET.mobile.clumps, `${clumps} clumps`);
  weather.set({ snow: 0, rain: 1, temperature: 12 });
  pass(12, 5);
  assert.ok(tree.snowLoad < 0.05 && weather.state.wet > 0.8);
  assert.ok(weather.object.getObjectByName("Rainfall").visible && tree.object.getObjectByName("Drips").visible);
  weather.set({ rain: 0 });
  pass(80, 3);
  assert.ok(weather.idle);
  assert.equal(tree.object.getObjectByName("SnowClumps"), undefined);
  weather.dispose();
  tree.dispose();
});

test("puddles fill the hollows first and take in ground as they rise", async () => {
  const { reliefData } = await server.ssrLoadModule("/src/three/relief.ts");
  const relief = reliefData();
  const size = Math.sqrt(relief.length / 4);
  const at = (x, y, c) => relief[(((y + size) % size) * size + ((x + size) % size)) * 4 + c];
  // A water level of `s` floods a share `s` of the ground.
  for (const level of [0.1, 0.3, 0.6]) {
    let under = 0;
    for (let i = 0; i < relief.length; i += 4) if (relief[i] < level) under++;
    assert.ok(Math.abs(under / (size * size) - level) < 0.01);
  }
  // It repeats without a seam, and hollows are wide: neighbours are alike everywhere, also across the border.
  for (const c of [0, 2]) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    let inside = 0;
    let border = 0;
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size - 1; j++) {
        const [x, y] = dx ? [j, i] : [i, j];
        inside = Math.max(inside, Math.abs(at(x, y, c) - at(x + dx, y + dy, c)));
      }
      const [x, y] = dx ? [size - 1, i] : [i, size - 1];
      border = Math.max(border, Math.abs(at(x, y, c) - at(x + dx, y + dy, c)));
    }
    assert.ok(border <= inside * 1.1, `seam ${border} against ${inside}`);
    assert.ok(inside < 0.25);
  }
});

test("snow lies on the ground in depth, and distant rain and snow hang behind the tree", () => {
  const tree = plant();
  const weather = new Weather({ quality: "mobile" });
  weather.add(tree);
  const part = (name) => weather.object.getObjectByName(name);
  const camera = new THREE.PerspectiveCamera();
  const step = () => weather.update(1 / 30, camera);
  weather.set({ snow: 1, temperature: -4 });
  weather.reset({ snow: 1, snowCover: 0.8 });
  step();
  assert.equal(part("SnowBlanket").visible, false, "there is no ground to lie on yet");
  weather.addGround(new THREE.MeshLambertMaterial());
  step();
  assert.ok(part("SnowBlanket").visible && part("SnowCurtain").visible && !part("RainCurtain").visible);

  // It banks up around the trunk, wherever the tree stands.
  tree.object.position.set(7, 0, -3);
  tree.object.updateMatrixWorld(true);
  const { foot } = tree.crown();
  assert.ok(Math.abs(foot.x - 7) < 1e-6 && Math.abs(foot.y + 3) < 1e-6 && foot.z > 0.2 && foot.z < 2);

  weather.set({ snow: 0, rain: 1, temperature: 12 });
  weather.reset({ rain: 1, puddles: 0.5 });
  step();
  assert.ok(!part("SnowBlanket").visible && part("RainCurtain").visible);
  // Drizzle has no curtain.
  weather.set({ rain: 0.05 });
  weather.reset({ rain: 0.05 });
  step();
  assert.equal(part("RainCurtain").visible, false);
  weather.dispose();
  tree.dispose();
});

test("reflections are drawn only when there are puddles, without the ground or the rain, and leave no trace", () => {
  const tree = plant();
  const weather = new Weather({ quality: "mobile" });
  const scene = new THREE.Scene();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshLambertMaterial());
  scene.add(ground, tree.object, weather.object);
  weather.add(tree);
  weather.addGround(ground.material);
  const camera = new THREE.PerspectiveCamera(40, 2, 0.1, 100);
  camera.position.set(0, 2, 12);
  const range = () => tree.object.children.filter((mesh) => mesh.geometry).map((mesh) => `${mesh.geometry.drawRange.start} ${mesh.geometry.drawRange.count} ${mesh.geometry.instanceCount}`).join();
  const whole = range();
  const calls = [];
  let target = null;
  const renderer = {
    shadowMap: { autoUpdate: true, needsUpdate: true },
    getRenderTarget: () => target,
    setRenderTarget: (next) => (target = next),
    clear() {},
    render: (_scene, from) => calls.push({ ground: ground.visible, weather: weather.object.visible, tree: tree.object.visible, y: from.position.y, width: target.width, height: target.height, lighter: range() !== whole, shadows: renderer.shadowMap.needsUpdate || renderer.shadowMap.autoUpdate }),
  };
  weather.renderReflections(renderer, scene, camera);
  weather.set({ rain: 1 });
  weather.reset({ rain: 1, puddles: 0 });
  weather.renderReflections(renderer, scene, camera);
  assert.equal(calls.length, 0);

  weather.reset({ rain: 1, wet: 1, puddles: 0.7 });
  weather.renderReflections(renderer, scene, camera);
  const { mirror } = core.EFFECT_BUDGET.mobile;
  assert.deepEqual(calls, [{ ground: false, weather: false, tree: true, y: -2, width: mirror, height: mirror / 2, lighter: true, shadows: false }]);
  assert.ok("CF_MIRROR" in ground.material.defines);
  assert.ok(ground.visible && weather.object.visible && target === null && range() === whole);
  assert.ok(renderer.shadowMap.autoUpdate && renderer.shadowMap.needsUpdate);

  // From below the ground there is nothing to see.
  camera.position.y = -1;
  weather.renderReflections(renderer, scene, camera);
  assert.equal(calls.length, 1);
  assert.equal(range(), whole);
  weather.dispose();
  assert.ok(!("CF_MIRROR" in ground.material.defines));
  tree.dispose();
});

test("effect budgets grow with quality and stay small on phones", () => {
  const { mobile, low, medium, high } = core.EFFECT_BUDGET;
  for (const key of Object.keys(mobile)) assert.ok(mobile[key] < low[key] && low[key] < medium[key] && medium[key] < high[key], key);
  // Triangles of everything that weather and seasons can add at once, counted on the real meshes.
  const extra = (quality) => {
    const b = core.EFFECT_BUDGET[quality];
    const tree = plant(quality);
    tree.setYear(0.8);
    tree.update(1 / 30);
    const weather = new Weather({ quality });
    const triangles = (mesh) => mesh.geometry.index.count / 3;
    const leaves = b.airLeaves * triangles(tree.object.getObjectByName("LeavesInAir")) + b.groundLeaves * triangles(tree.object.getObjectByName("LeavesOnGround"));
    const surfaces = ["SnowBlanket", "RainCurtain", "SnowCurtain"].reduce((sum, name) => sum + triangles(weather.object.getObjectByName(name)), 0);
    weather.dispose();
    tree.dispose();
    return leaves + surfaces + 2 * (Math.max(b.flakes, b.drops) + b.splashes + b.clumps + b.puffs + b.drips);
  };
  assert.ok(extra("mobile") < 40000);
  assert.ok(extra("medium") < 200000);
});
