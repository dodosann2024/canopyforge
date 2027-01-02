// Compiled by types.test.mjs against the published declarations. Nothing in here runs.
import * as THREE from "three";
import {
  createForest,
  createTree,
  createWeather,
  createWind,
  defaultParams,
  forestTrees,
  growTree,
  PARAM_LIMITS,
  QUALITY_BUDGET,
  SPECIES,
  SPECIES_IDS,
  Tree,
  type FlowerLook,
  type Forest,
  type ForestOptions,
  type ForestStats,
  type GrowResult,
  type Quality,
  type Shelter,
  type SpeciesDef,
  type SpeciesId,
  type TreeOptions,
  type TreeParams,
  type TreeStats,
  type Weather,
  type WeatherState,
  type WindClip,
  type WindControl,
  type Collider,
  windShader,
  type Wind,
  type WindSample,
} from "canopyforge";
import { CALM_WEATHER, growTree as growInWorker, sampleGrowth, WeatherModel, type GrowthSample } from "canopyforge/core";
import { exportTreeGlb, SEASONS, type TreeGlbOptions } from "canopyforge/glb";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
function check<T extends true>(ok?: T): void {
  void ok;
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();
const renderer = new THREE.WebGLRenderer();
const sun = new THREE.DirectionalLight();

const options: TreeOptions = { species: "maple", age: 30, seed: 7, quality: "high", growLength: 0.5 };
const tree = createTree(options);
check<Equal<typeof tree, Tree>>();
scene.add(tree.object);
const wind: WindControl = { direction: [1, 0, 0.2], strength: 6 };
const clip: WindClip = { duration: 8, loop: true, base: 2, gusts: [{ id: "a", time: 3, peak: 12, length: 2 }] };
tree.setWind(wind);
tree.setWind({ direction: new THREE.Vector3(1, 0, 0), curve: clip });
tree.setYear(0.78);
tree.setYear(null);
tree.playYear(60, { from: 0.2, loop: false });
tree.setLeafFall({ enabled: true, mode: "autumn", rate: 2 });
tree.setDisplay("skeleton");
tree.update(1 / 60);
const stats: TreeStats = tree.getStats();
check<Equal<typeof stats.height, number>>();
check<Equal<ReturnType<Tree["getYear"]>, number | null>>();

const ids: SpeciesId[] = ["sycamore", "oak", "willow", "birch", "pine", "spruce", "maple", "cherry", "silverBirch", "weepingWillow", "palm", "shrub", "boxwood", "grandSakura", "ancientSakura", "worldTree"];
check<Equal<(typeof ids)[number], (typeof SPECIES_IDS)[number]>>();
const definition: SpeciesDef = SPECIES.palm;
const petals: FlowerLook | undefined = SPECIES.grandSakura.look.flower;
const giants: ForestOptions = { species: [{ species: "worldTree", weight: 1 }, { species: "maple", weight: 20 }] };
const levels: Record<Quality, number> = { mobile: 0, low: 1, medium: 2, high: 3 };
for (const level of Object.keys(levels) as Quality[]) QUALITY_BUDGET[level].leafScale.toFixed();
PARAM_LIMITS.age.max.toFixed();

const params: TreeParams = { ...defaultParams("oak"), age: 60 };
const grown: GrowResult = growTree(params);
const same: GrowResult = growInWorker(params);
Tree.fromResult(grown, "low").dispose();
Tree.fromResult(same, { quality: "low" }).dispose();
const sample: GrowthSample = sampleGrowth(grown, 12.5);

const plan: ForestOptions = {
  count: 300,
  area: { radius: 80 },
  species: ["oak", { species: "birch", weight: 2, age: [15, 30], params: { addFork: 0.2 } }],
  clearings: [{ x: 0, z: 0, radius: 8 }],
  height: (x, z) => Math.sin(x) + z,
  keep: (x) => x > 0,
  quality: "medium",
};
const forest: Forest = createForest({ ...plan, results: forestTrees(plan, "medium").map((kind) => growTree(kind.params)) });
forest.scatter({ count: 500, scale: [0.7, 1.2] });
forest.aimShadow(sun, camera);
forest.update(1 / 60, camera);
forest.prepare(renderer);
const counted: ForestStats = forest.getStats();

const weather: Weather = createWeather({ rain: 0.6, quality: "low" });
const ground = new THREE.MeshStandardMaterial();
weather.add(tree);
weather.add(forest);
weather.addGround(ground);
weather.removeGround(ground);
weather.set({ snow: 0.5, temperature: -4 });
weather.reset({ snowCover: 0.8 });
weather.renderReflections(renderer, scene, camera);
const state: Readonly<WeatherState> = weather.state;
const model = new WeatherModel();
model.set(CALM_WEATHER);
const crown: Shelter = tree.crown();

const air: Wind = createWind({ direction: new THREE.Vector3(0, 0, 1), strength: 5, height: (x, z) => x + z });
air.gust({ peak: 18 });
air.update(1 / 60);
tree.setWind(air);
forest.setWind(air);
const plain: WindSample = tree.sampleWind([0, 1, 0]);
const felt: THREE.Vector3 = air.sample(new THREE.Vector3(1, 2, 3), air.time + 1, new THREE.Vector3());
const blades = new THREE.ShaderMaterial({ uniforms: { ...windShader(air).uniforms } });
const hero: Collider = { start: new THREE.Vector3(), end: [0, 1.5, 0], radius: 0.3 };
tree.addColliders([hero]);
forest.addColliders([hero, { center: new THREE.Mesh().position, radius: 0.5 }]);
forest.removeColliders();
tree.push([0, 1, 0], new THREE.Vector3(40, 0, 0));
const saving: TreeGlbOptions = { quality: "low", growth: { seconds: 6 }, variants: { ...SEASONS }, sway: { strength: 8 } };
const saved: Promise<ArrayBuffer> = exportTreeGlb(grown, saving);

// @ts-expect-error a ball needs a radius
tree.addColliders([{ center: [0, 0, 0] }]);
// @ts-expect-error unknown species
createTree({ species: "baobab" });
// @ts-expect-error unknown quality level
createTree({ quality: "ultra" });
// @ts-expect-error misspelled option
createTree({ sead: 4 });
// @ts-expect-error a forest needs the camera
forest.update(1 / 60);
// @ts-expect-error rain is a number
weather.set({ rain: "heavy" });
// @ts-expect-error read-only
tree.quality = "low";

export { blades, counted, crown, felt, plain, saved, definition, petals, giants, ids, sample, state };
