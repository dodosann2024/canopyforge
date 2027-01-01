import * as THREE from "three";
import { FOREST_BUDGET, fitDetail, forestTrees, MESH_LEVELS, scatterForest, treeDetail, WindTrail, type ForestBudget, type ForestLayout, type ForestPlan, type ForestTree, type ScatterOptions, type TreeDetail } from "../core/forest";
import { place, TouchField, type Collider, type Place } from "../core/contact";
import { growTree } from "../core/grow";
import { autumnLean, foliageShare, isEvergreen, wrapYear } from "../core/season";
import { SPECIES } from "../core/species";
import type { GrowResult, Quality, SpeciesId, WindClip } from "../core/types";
import type { WeatherState } from "../core/weather";
import { Wind, type WindSample } from "../core/wind";
import { windSpeedAt } from "../core/windclip";
import { makeCardTexture } from "./forestCard";
import { FallingLeaves, ForestFloor, litterOf } from "./forestGround";
import { Impostor, ImpostorBaker, makeImpostorMaterial, share } from "./forestImpostor";
import { buildTreeParts, cardSpan, levelTriangles, type TreeParts } from "./forestParts";
import { makeBranchMaterial, makeCardMaterial, makeForestDepth, type ForestUniforms, type KindUniforms } from "./forestShaders";
import { isHardy, lookDefines, setFeature, type VelocityUniforms } from "./shaders";
import { barkMean, paintBark } from "./bark";
import { loadBarkTextures, type BarkTextures } from "./textures";
import { Bodies, bodyUniforms, FieldTexture } from "./touch";
import type { TreeRenderOptions, WindControl } from "./Tree";

/** Options of `createForest`. */
export interface ForestOptions extends ForestPlan, TreeRenderOptions {
  /** Trees grown elsewhere, for example in workers, in the order of `forestTrees(plan, quality)`. */
  results?: GrowResult[];
  /** Draw soft shadows, and leaf litter in autumn, on the ground below the trees. On by default. */
  floor?: boolean;
}

/** What a forest draws, for display. */
export interface ForestStats {
  /** Trees in the forest. */
  trees: number;
  /** Trees inside the view. */
  visible: number;
  /** Trees per mesh level, near to far. */
  meshes: number[];
  /** Trees drawn as flat pictures. */
  impostors: number;
  /** Triangles that the last `update` asked for, without shadows and other objects. */
  triangles: number;
  /** Draw calls without shadows. */
  drawCalls: number;
  /** Triangles drawn into the shadow map. */
  shadowTriangles: number;
  /** Draw calls for the shadow map. */
  shadowDrawCalls: number;
  /** Different trees that were grown. */
  variants: number;
  /** Buffers and textures of the forest in bytes. */
  memory: number;
}

/** A gust crosses the forest at this speed, m/s. */
const GUST_SPEED = 14;
/** Bodies farther than this from the camera are left out, in metres. */
const TOUCH_RANGE = 60;
/** Floats per instance: foot and scale, heading, random number, share of leaves, wind now and before, impostor share. */
const STRIDE = 11;
/** Share of the leaf cards drawn into shadow maps and below the impostor limit. */
const SHADOW_KEEP = MESH_LEVELS[2] * 0.9;
/** Share of the sun that a crown stops without leaves and in full leaf. */
const CROWN_DENSITY = [0.18, 0.95] as const;

/** Instance data of everything drawn from one grown tree at one level. */
class Batch {
  readonly buffer: THREE.InstancedInterleavedBuffer;
  readonly data: Float32Array;
  readonly meshes: THREE.Mesh<THREE.InstancedBufferGeometry>[] = [];
  count = 0;

  constructor(capacity: number) {
    this.data = new Float32Array(Math.max(1, capacity) * STRIDE);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
  }

  attach(source: THREE.BufferGeometry, material: THREE.Material, indices = Infinity): THREE.Mesh<THREE.InstancedBufferGeometry> {
    const geometry = share(source);
    const names: [string, number, number][] = [["iPlace", 4, 0], ["iForm", 4, 4], ["iWind", 2, 8], ["iFade", 1, 10]];
    for (const [name, size, offset] of names) geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, size, offset));
    geometry.setDrawRange(0, indices);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    this.meshes.push(mesh);
    return mesh;
  }

  /** Hand the instances to the graphics card, along with `extra` ones behind them that are not drawn yet. */
  commit(extra: number): void {
    const written = this.count + extra;
    if (written > 0) {
      this.buffer.clearUpdateRanges();
      this.buffer.addUpdateRange(0, written * STRIDE);
      this.buffer.needsUpdate = true;
    }
    for (const mesh of this.meshes) {
      mesh.geometry.instanceCount = this.count;
      mesh.visible = this.count > 0;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      // The shared buffers belong to the grown tree and may still be in use.
      for (const name of ["iPlace", "iForm", "iWind", "iFade"]) mesh.geometry.deleteAttribute(name);
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
}

/** One grown tree and everything needed to draw copies of it. */
interface Form {
  tree: ForestTree;
  result: GrowResult;
  parts: TreeParts;
  impostor: Impostor;
  baked: { leafy: boolean; bare: boolean };
  triangles: number[];
  materials: { card: THREE.MeshStandardMaterial; branch: THREE.MeshStandardMaterial; far: THREE.MeshStandardMaterial };
  depth: { card: THREE.MeshDepthMaterial; branch: THREE.MeshDepthMaterial };
  levels: Batch[];
  far: Batch;
  shadow: Batch;
}

/**
 * Many trees at once. A few trees are grown and drawn over and over, each copy with
 * its own size, heading, colour and movement. Trees close to the camera are meshes,
 * far ones are pictures taken from the right direction, and both share one look.
 *
 * Add `object` to the scene and call `update` with the camera once per frame.
 */
export class Forest {
  /** Add this to your scene. */
  readonly object = new THREE.Group();
  /** Level of detail it was built with. */
  readonly quality: Quality;
  /** Limits of that level. */
  readonly budget: Readonly<ForestBudget>;
  /** Resolves once the bark images are decoded. The forest can be drawn before that. */
  readonly ready: Promise<void>;

  private plan: ForestPlan;
  private readonly forms: Form[];
  private layout!: ForestLayout;
  /** Per tree: how many seconds after the first tree a gust arrives. */
  private delay = new Float32Array(0);
  private windNow = new Float32Array(0);
  private windBefore = new Float32Array(0);
  private distance = new Float32Array(0);
  private readonly uniforms: ForestUniforms;
  private readonly kinds = new Map<SpeciesId, KindUniforms>();
  private readonly barks = new Map<SpeciesId, BarkTextures>();
  /** Species with a bark of their own wear it unless the caller brings one. */
  private readonly ownBark: boolean;
  private readonly owned: { dispose(): void }[] = [];
  private readonly view: VelocityUniforms | null;
  private readonly square = new THREE.BufferGeometry();
  private readonly floor: ForestFloor | null;
  private readonly loose: FallingLeaves;
  private readonly trail = new WindTrail();
  private readonly toBake: (() => void)[] = [];
  private baker: ImpostorBaker | null = null;
  /** Known from the first draw on. */
  private renderer: THREE.WebGLRenderer | null = null;
  private lines = 1080;
  /** `lines` that `factor` was worked out for. */
  private fitted = 0;
  private readonly windWorld = new THREE.Vector3(1, 0, 0.22).normalize();
  private windStrength = 3.2;
  private windEnabled = true;
  private windCurve: WindClip | null = null;
  private windTime = 0;
  private windTimeExternal = false;
  private wind: Wind | null = null;
  /** When a gust reaches the first tree, by the clock of `delay`. */
  private first = 0;
  /** Exists only once something may touch the trees. */
  private contact: { bodies: Bodies; field: TouchField; texture: FieldTexture } | null = null;
  private flow = 0;
  private clock = 0;
  private year: number | null = null;
  private yearSpeed = 0;
  private yearLoop = true;
  private season = 0;
  private weather: WeatherState | null = null;
  private weatherPace = 1;
  private load = 0;
  /** Scale on sizes that keeps the meshes within the budget. It follows slowly, so detail does not flicker. */
  private factor = 0;
  private light: THREE.DirectionalLight | null = null;
  private aimed = false;
  private readonly focus = new THREE.Vector3();
  private stats: ForestStats = { trees: 0, visible: 0, meshes: [0, 0, 0], impostors: 0, triangles: 0, drawCalls: 0, shadowTriangles: 0, shadowDrawCalls: 0, variants: 0, memory: 0 };
  private disposed = false;

  constructor(options: ForestOptions = {}) {
    const { quality = "medium", bark, velocity, results, floor = true, ...plan } = options;
    const trees = forestTrees(plan, quality);
    if (results && results.length !== trees.length) throw new Error(`CanopyForge: this forest needs ${trees.length} grown trees, got ${results.length}`);
    this.plan = plan;
    this.quality = quality;
    this.view = velocity ?? null;
    const budget = (this.budget = FOREST_BUDGET[quality]);
    this.object.name = "CanopyForgeForest";
    this.uniforms = {
      cfClock: { value: new THREE.Vector4() },
      cfWind: { value: new THREE.Vector3(1, 0, 0) },
      cfSunward: { value: new THREE.Vector3(0.3, 0.8, 0.5).normalize() },
      cfShade: { value: new THREE.Vector3() },
      cfTime: { value: new THREE.Vector2(0.5, 0) },
      cfRain: { value: new THREE.Vector4() },
      cfLoad: { value: 0 },
      cfSmooth: { value: 0 },
      cfSky: { value: new THREE.Color(0.5, 0.55, 0.6) },
      cfField: { value: null },
      cfFieldBefore: { value: null },
      cfFieldLow: { value: new THREE.Vector3() },
      cfFieldHigh: { value: new THREE.Vector3() },
      ...bodyUniforms(),
    };
    this.square.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    this.square.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    this.square.setIndex([0, 1, 2, 2, 1, 3]);
    this.owned.push(this.square);

    this.ownBark = !bark;
    const barkMaps = bark ?? loadBarkTextures();
    if (!bark) this.owned.push(barkMaps.map, ...(barkMaps.normalMap ? [barkMaps.normalMap] : []));
    this.ready = barkMaps.ready ?? Promise.resolve();
    this.forms = trees.map((tree, i) => this.makeForm(tree, results?.[i] ?? growTree(tree.params), barkMaps));

    this.floor = floor ? new ForestFloor(this.uniforms, this.view) : null;
    if (this.floor) this.object.add(this.floor.mesh);
    // Loose leaves look like those of the first species that sheds any.
    const ids = trees.map((tree) => tree.params.species);
    const shedding = ids.find((id) => !isHardy(id)) ?? ids[0];
    this.loose = new FallingLeaves(this.uniforms, this.kinds.get(shedding)!, budget.leaves, SPECIES[shedding].look.leafSize * 1.25, this.view, lookDefines(shedding));
    this.object.add(this.loose.mesh);
    this.owned.push(this.loose);
    if (this.floor) this.owned.push(this.floor);
    this.scatter({});
    this.applyYear();
  }

  private makeForm(tree: ForestTree, result: GrowResult, bark: BarkTextures): Form {
    const { budget, uniforms, view } = this;
    const { species } = result.params;
    const { look } = SPECIES[species];
    let kind = this.kinds.get(species);
    if (!kind) {
      const cards = makeCardTexture(species, budget.cardTexture);
      this.owned.push(cards);
      kind = {
        cfLeafColor: { value: new THREE.Color(...look.leaf) },
        cfLeafThrough: { value: new THREE.Color(...look.leafThrough) },
        cfHabit: { value: new THREE.Vector2(isEvergreen(species) ? 1 : 0, autumnLean(species)) },
        cfCards: { value: cards },
        cfSpan: { value: cardSpan(look) },
        cfPlain: { value: 0 },
      };
      this.kinds.set(species, kind);
      const own = this.ownBark ? paintBark(species) : null;
      if (own) this.owned.push(own.map, own.normalMap);
      this.barks.set(species, own ?? bark);
    }
    const parts = buildTreeParts(result, budget);
    const barkColor = new THREE.Color(...look.bark);
    const cards = kind.cfCards.value;
    const impostor = new Impostor(parts, cards, kind.cfSpan.value, barkColor, budget, this.ownBark ? barkMean(species) : null, look.twig ? (look.twigSize ?? 0.05) : 0);
    const wood = this.barks.get(species)!;
    const materials = {
      card: makeCardMaterial(uniforms, kind, impostor.uniforms, view),
      branch: makeBranchMaterial(
        { map: wood.map, normalMap: this.quality === "mobile" ? null : (wood.normalMap ?? null), normalScale: new THREE.Vector2(1.5, 1.5), color: barkColor },
        uniforms,
        kind,
        impostor.uniforms,
        view,
      ),
      far: makeImpostorMaterial(uniforms, kind, impostor.uniforms, cards.userData.detail as number, this.quality === "mobile", view),
    };
    const depth = { card: makeForestDepth("card", uniforms, kind), branch: makeForestDepth("branch", uniforms, kind) };
    const defines = { ...lookDefines(species), ...(parts.whole ? { CF_WHOLE: "" } : {}) };
    for (const material of [...Object.values(materials), ...Object.values(depth)]) material.defines = { ...material.defines, ...defines };
    this.owned.push(parts.cards, parts.wood.fine, parts.wood.coarse, impostor, ...Object.values(materials), ...Object.values(depth));
    const triangles = MESH_LEVELS.map((_, level) => {
      const t = levelTriangles(parts, level);
      return t.cards + t.wood;
    });
    const made: Form = { tree, result, parts, impostor, baked: { leafy: false, bare: false }, triangles, materials, depth, levels: [], far: null!, shadow: null! };
    this.toBake.push(() => this.bake(made, "leafy"));
    return made;
  }

  /** Buffers for as many copies as the layout has. */
  private makeBatches(form: Form, capacity: number): void {
    for (const batch of [...form.levels, form.far, form.shadow]) batch?.dispose();
    const { parts, materials, depth } = form;
    form.levels = MESH_LEVELS.map((_, level) => {
      const batch = new Batch(capacity);
      const { cards, wood } = levelTriangles(parts, level);
      batch.attach(level === 0 ? parts.wood.fine : parts.wood.coarse, materials.branch, wood * 3);
      batch.attach(parts.cards, materials.card, cards * 3);
      for (const mesh of batch.meshes) mesh.receiveShadow = true;
      return batch;
    });
    form.far = new Batch(capacity);
    form.far.attach(this.square, materials.far);
    form.shadow = new Batch(capacity);
    const { cards, wood } = levelTriangles(parts, 2);
    form.shadow.attach(parts.wood.coarse, materials.branch, wood * 3).customDepthMaterial = depth.branch;
    form.shadow.attach(parts.cards, materials.card, cards * 3).customDepthMaterial = depth.card;
    for (const mesh of form.shadow.meshes) {
      const { geometry } = mesh;
      mesh.castShadow = true;
      // Only the shadow pass draws these. An instance count of 0 draws nothing.
      mesh.onBeforeShadow = () => (geometry.instanceCount = form.shadow.count);
      mesh.onAfterShadow = () => (geometry.instanceCount = 0);
    }
    for (const batch of [...form.levels, form.far, form.shadow]) this.object.add(...batch.meshes);
    for (const batch of [...form.levels, form.far]) for (const mesh of batch.meshes) mesh.onBeforeRender = (renderer) => this.beforeDraw(renderer);
  }

  private beforeDraw(renderer: THREE.WebGLRenderer): void {
    const target = renderer.getRenderTarget();
    // Reflections and other small pictures say nothing about the size of trees on screen.
    this.lines = target && target.height > 256 ? target.height : renderer.domElement.height;
    this.uniforms.cfSmooth.value = (target ? target.samples > 0 : renderer.getContextAttributes()?.antialias) ? 1 : 0;
    this.renderer = renderer;
  }

  /** Take one picture per frame. This has to wait for `update`: drawing in the middle of a draw upsets three.js. */
  private bakeNext(): void {
    if (this.toBake.length === 0 || !this.renderer) return;
    this.baker ??= new ImpostorBaker(this.renderer);
    this.toBake.shift()!();
    if (this.toBake.length === 0) this.freeBaker();
  }

  private bake(form: Form, what: "leafy" | "bare"): void {
    if (!this.baker || form.baked[what]) return;
    form.impostor.bake(this.baker, what);
    form.baked[what] = true;
    // It costs less from now on, so work out the detail afresh.
    this.factor = 0;
  }

  private freeBaker(): void {
    this.baker?.dispose();
    this.baker = null;
  }

  /** Take the pictures for far trees now instead of one per frame during the first frames. */
  prepare(renderer: THREE.WebGLRenderer): void {
    this.lines = renderer.domElement.height;
    this.baker ??= new ImpostorBaker(renderer);
    for (const job of this.toBake.splice(0)) job();
    this.freeBaker();
  }

  /** Where the trees stand. Read-only; use `scatter` to change it. */
  get placement(): Readonly<ForestLayout> {
    return this.layout;
  }

  /** The grown trees. Every tree of the forest is a copy of one of them. */
  get results(): readonly GrowResult[] {
    return this.forms.map((form) => form.result);
  }

  /** Place the trees again, for example with another count or area. Nothing is grown, so this is quick. */
  scatter(options: ScatterOptions): void {
    this.plan = { ...this.plan, ...options };
    const layout = (this.layout = scatterForest(this.plan, this.forms.map((form) => form.tree)));
    const uses = this.forms.map(() => 0);
    for (let i = 0; i < layout.count; i++) uses[layout.tree[i]]++;
    this.forms.forEach((form, i) => this.makeBatches(form, uses[i]));
    this.delay = new Float32Array(layout.count);
    this.windNow = new Float32Array(layout.count).fill(this.currentWindSpeed());
    this.windBefore = this.windNow.slice();
    this.distance = new Float32Array(layout.count);
    this.setDelays();
    this.floor?.place(layout, this.forms.map((form) => form.parts), this.plan.height, this.forms.map((form) => litterOf(form.result.params.species)));
    this.stats.trees = layout.count;
    this.stats.variants = this.forms.length;
    this.stats.memory = this.measure();
  }

  /** Set direction and speed of the wind, or a gust curve, or follow a `Wind` that the whole scene shares. Gusts travel through the forest. */
  setWind(control: WindControl | Wind): void {
    this.wind = control instanceof Wind ? control : null;
    if (control instanceof Wind) return;
    if (control.enabled !== undefined) this.windEnabled = control.enabled;
    if (control.direction) {
      const [x, , z] = Array.isArray(control.direction) ? control.direction : control.direction.toArray();
      const before = this.windWorld.clone();
      this.windWorld.set(x, 0, z);
      if (this.windWorld.lengthSq() < 1e-6) this.windWorld.set(1, 0, 0);
      this.windWorld.normalize();
      if (before.distanceToSquared(this.windWorld) > 1e-8) this.setDelays();
    }
    if (control.strength !== undefined) this.windStrength = Math.max(0, control.strength);
    if (control.curve !== undefined) this.windCurve = control.curve;
    if (control.time !== undefined) {
      this.windTime = control.time;
      this.windTimeExternal = true;
    }
  }

  /** Wind where it enters the forest, m/s. */
  currentWindSpeed(): number {
    if (this.wind) return this.wind.speed;
    if (!this.windEnabled) return 0;
    return this.windCurve ? windSpeedAt(this.windCurve, this.windTime) : this.windStrength;
  }

  /** Horizontal unit vector the wind blows toward, in world space. */
  get windDirection(): Readonly<THREE.Vector3> {
    return this.windWorld;
  }

  /**
   * Wind velocity in m/s at a place in world space, as the trees there feel it.
   * @param position place in world space
   * @param time seconds on the clock of the shared `Wind`; without one the forest only knows the present
   * @param out object that receives x, y and z, such as a `THREE.Vector3`; by default a new one
   */
  sampleWind<T extends WindSample = WindSample>(position: Place, time?: number, out: T = { x: 0, y: 0, z: 0 } as T): T {
    if (this.wind) return this.wind.sample(position, time, out);
    const [x, , z] = place(position);
    const speed = this.trail.at(Math.max(0, (x * this.windWorld.x + z * this.windWorld.z) / GUST_SPEED - this.first));
    out.x = this.windWorld.x * speed;
    out.y = 0;
    out.z = this.windWorld.z * speed;
    return out;
  }

  /**
   * Spheres and capsules that push branches and leaves aside, on every tree close enough to the
   * camera to be a mesh. They are read on every `update`, so move them as you like. An empty
   * list only gets the forest ready, which avoids a short pause when the first one is added.
   */
  addColliders(colliders: Iterable<Collider>): void {
    this.touchable().bodies.add(colliders);
  }

  /** Take colliders away again, by default all of them. Branches that were held swing back. */
  removeColliders(colliders?: Iterable<Collider>): void {
    this.contact?.bodies.remove(colliders);
  }

  /**
   * Hit the trees. Every thin branch and leaf near the place is knocked aside and swings back.
   * @param point place in world space
   * @param impulse direction and strength in newton seconds, in world space; a thrown ball has about 10, a tackle 300
   * @param radius how far around the place it acts in metres
   */
  push(point: Place, impulse: Place, radius = 1.2): void {
    const { field } = this.touchable();
    this.object.updateWorldMatrix(true, false);
    const shrink = 1 / this.object.matrixWorld.getMaxScaleOnAxis();
    const at = this.object.worldToLocal(new THREE.Vector3(...place(point)));
    const turn = this.object.getWorldQuaternion(new THREE.Quaternion()).invert();
    const hit = new THREE.Vector3(...place(impulse)).applyQuaternion(turn);
    field.push(at.x, at.y, at.z, hit.x, hit.y, hit.z, radius * shrink);
  }

  private touchable(): NonNullable<Forest["contact"]> {
    if (!this.contact) {
      const field = new TouchField();
      const texture = new FieldTexture(field, this.uniforms);
      this.contact = { bodies: new Bodies(this.uniforms), field, texture };
      this.owned.push(texture);
      for (const { materials, depth } of this.forms) for (const material of [materials.card, materials.branch, depth.card, depth.branch]) setFeature(material, "CF_TOUCH", true);
    }
    return this.contact;
  }

  private stepContact(dt: number, camera: THREE.Camera): void {
    if (!this.contact) return;
    const { bodies, field, texture } = this.contact;
    const eye = this.object.worldToLocal(new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld));
    // The cells repeat, so far bodies would only take them away from near ones.
    bodies.update(this.object, ({ now }) => Math.hypot(now[0] - eye.x, now[1] - eye.y, now[2] - eye.z) - TOUCH_RANGE);
    field.step(dt, bodies.near);
    texture.upload();
  }

  /** 0 summer, 1 late autumn. Only tints; use `setYear` to let the leaves come down too. */
  setSeason(season: number): void {
    this.season = Math.min(1, Math.max(0, season));
    this.applyYear();
  }

  /** The value last given to `setSeason`. */
  getSeason(): number {
    return this.season;
  }

  /**
   * Show the forest at a time of year, 0 for 1 January to 1 for 31 December.
   * Each tree is a few days early or late. `null` brings back plain summer.
   */
  setYear(time: number | null): void {
    this.yearSpeed = 0;
    this.year = time === null ? null : wrapYear(time);
    this.applyYear();
  }

  /** Current time of year, or null when none is set. */
  getYear(): number | null {
    return this.year;
  }

  /** Let the year run by itself. `seconds` is the length of one year. */
  playYear(seconds = 60, { from = this.year ?? 0.12, loop = true }: { from?: number; loop?: boolean } = {}): void {
    this.setYear(from);
    this.yearSpeed = 1 / Math.max(1, seconds);
    this.yearLoop = loop;
  }

  /** Hold the current time of year. */
  pauseYear(): void {
    this.yearSpeed = 0;
  }

  /** Whether the year runs by itself. */
  get isYearPlaying(): boolean {
    return this.yearSpeed > 0;
  }

  /** Rain, snow and wetness acting on the forest. `Weather` calls this for everything added to it. */
  setWeather(state: WeatherState | null, { pace = 1, sky }: { pace?: number; sky?: THREE.Color; light?: THREE.Color } = {}): void {
    this.weather = state;
    this.weatherPace = pace;
    if (!state) this.load = 0;
    if (sky) this.uniforms.cfSky.value.copy(sky);
    for (const { materials } of this.forms) for (const material of Object.values(materials)) setFeature(material, "CF_WEATHER", state !== null);
  }

  /** Mean snow load on the branches, 0..1. */
  get snowLoad(): number {
    return this.load;
  }

  /** Put a snow load on every tree at once, 0..1. */
  setSnowLoad(load: number): void {
    this.load = Math.min(1, Math.max(0, load));
  }

  /** Point in world space that the camera looks at, on the ground of the forest. Set by `update`. */
  get lookingAt(): Readonly<THREE.Vector3> {
    return this.focus;
  }

  /** @internal Draw every tree as an impostor, for reflections. */
  setCoarse(on: boolean): void {
    for (const form of this.forms) {
      if (!form.baked.leafy) continue;
      const { far, levels } = form;
      const near = levels.reduce((sum, batch) => sum + batch.count, 0);
      // The meshes in view have been noted down behind the impostors, see `update`.
      for (const mesh of far.meshes) {
        mesh.geometry.instanceCount = far.count + (on ? near : 0);
        mesh.visible = mesh.geometry.instanceCount > 0;
      }
      form.impostor.uniforms.uFull.value = on ? 1 : 0;
      for (const batch of levels) for (const mesh of batch.meshes) mesh.visible = !on && batch.count > 0;
    }
  }

  /**
   * Fit the shadow of a directional light to the part of the forest in front of
   * the camera. Call it after moving the camera and before `update`. Trees
   * beyond the shadow map still get shading and a soft shadow on the ground.
   * Keeps the direction of the light and changes its position, target and shadow camera.
   */
  aimShadow(light: THREE.DirectionalLight, camera: THREE.Camera): void {
    const range = this.budget.shadowRange;
    this.look(camera);
    this.light = light;
    this.aimed = light.castShadow;
    const { shadow } = light;
    const size = this.budget.shadowMap;
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.set(size, size);
      shadow.map?.dispose();
      shadow.map = null;
    }
    const cam = shadow.camera;
    const reach = range * 1.08;
    if (cam.right !== reach) {
      cam.left = cam.bottom = -reach;
      cam.right = cam.top = reach;
      cam.near = 1;
      cam.far = range * 5;
      cam.updateProjectionMatrix();
    }
    const toward = light.position.clone().sub(light.target.position).normalize();
    // Move in whole texels, or the edges of shadows crawl along with the camera.
    const turn = new THREE.Matrix4().lookAt(toward, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    const texel = (reach * 2) / size;
    const at = this.focus.clone().applyMatrix4(turn.clone().transpose());
    at.set(Math.round(at.x / texel) * texel, Math.round(at.y / texel) * texel, at.z).applyMatrix4(turn);
    light.target.position.copy(at);
    light.position.copy(at).addScaledVector(toward, range * 2.5);
    light.target.updateMatrixWorld();
    light.updateMatrixWorld();
  }

  /** Middle of the area in front of the camera that matters most. */
  private look(camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    const from = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const ahead = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
    const ground = this.object.getWorldPosition(new THREE.Vector3()).y;
    const flat = Math.hypot(ahead.x, ahead.z);
    const reach = this.budget.shadowRange * 0.78;
    const drop = ahead.y < -1e-3 ? ((from.y - ground) / -ahead.y) * flat : Infinity;
    // From high up everything of interest lies around the point the camera looks at. Change over
    // gradually, or shadows jump while the camera rises.
    const near = Math.min(drop, reach);
    const out = near + (Math.min(drop, reach * 8) - near) * THREE.MathUtils.smoothstep(from.y - ground, reach * 0.4, reach * 1.6);
    this.focus.set(from.x, ground, from.z);
    if (flat > 1e-3) this.focus.add(new THREE.Vector3(ahead.x / flat, 0, ahead.z / flat).multiplyScalar(out));
  }

  /**
   * Advance wind and seasons and choose what to draw for this camera.
   * Call it once per frame after the camera has moved.
   */
  update(dt: number, camera: THREE.Camera, time = this.clock + dt): void {
    if (this.disposed) return;
    const step = Math.min(Math.max(dt, 0), 0.25);
    const before = this.clock;
    this.clock = time;
    this.bakeNext();
    this.stepWind(step, before);
    this.stepYear(step);
    this.stepWeather(step, before);
    this.look(camera);
    this.stepContact(step, camera);
    this.findSun();
    this.choose(camera, step);
    this.loose.step(this.layout, this.forms.map((form) => form.parts), this.forms.map((form) => form.result.params.species), this.object.worldToLocal(this.focus.clone()), this.year, this.currentWindSpeed(), this.clock);
  }

  private stepWind(dt: number, before: number): void {
    if (this.windCurve && !this.windTimeExternal) {
      this.windTime += dt;
      if (this.windCurve.loop) this.windTime %= this.windCurve.duration;
    }
    const { wind } = this;
    const speed = this.currentWindSpeed();
    this.trail.push(speed, dt);
    this.windBefore.set(this.windNow);
    if (wind) this.feel(wind);
    else for (let i = 0; i < this.layout.count; i++) this.windNow[i] = this.trail.at(this.delay[i]);
    const flow = this.flow;
    this.flow += (0.55 + speed * 0.052) * dt;
    this.uniforms.cfClock.value.set(this.flow, flow, this.clock, before);
    this.object.updateWorldMatrix(true, false);
    const turn = this.object.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.uniforms.cfWind.value.copy(this.windWorld).applyQuaternion(turn).setY(0).normalize();
  }

  /** Wind of a shared `Wind` at the crown of each tree. */
  private feel(wind: Wind): void {
    if (this.windWorld.x !== wind.direction.x || this.windWorld.z !== wind.direction.z) {
      this.windWorld.set(wind.direction.x, 0, wind.direction.z);
      this.setDelays();
    }
    const { position, scale, tree, count } = this.layout;
    this.object.updateWorldMatrix(true, false);
    const at = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      at.fromArray(position, i * 3);
      at.y += this.forms[tree[i]].parts.crown[0] * scale[i];
      at.applyMatrix4(this.object.matrixWorld);
      this.windNow[i] = wind.flowAt(at.x, at.y, at.z);
    }
  }

  private setDelays(): void {
    if (!this.layout) return;
    const { position, count } = this.layout;
    this.object.updateWorldMatrix(true, false);
    const at = new THREE.Vector3();
    let first = Infinity;
    for (let i = 0; i < count; i++) {
      at.fromArray(position, i * 3).applyMatrix4(this.object.matrixWorld);
      this.delay[i] = at.dot(this.windWorld) / GUST_SPEED;
      first = Math.min(first, this.delay[i]);
    }
    for (let i = 0; i < count; i++) this.delay[i] -= first;
    this.first = first;
  }

  private stepYear(dt: number): void {
    if (this.yearSpeed === 0 || this.year === null) return;
    let next = this.year + dt * this.yearSpeed;
    if (!this.yearLoop && next >= 1) {
      next = 0.9999;
      this.yearSpeed = 0;
    }
    this.year = wrapYear(next);
    this.applyYear();
  }

  private applyYear(): void {
    const on = this.year !== null || this.season > 0;
    const hold = this.year === null;
    // Colour only: between the first leaves turning and the last ones drying up.
    this.uniforms.cfTime.value.set(this.year ?? 0.66 + 0.18 * this.season, hold ? 1 : 0);
    const [bare, full] = CROWN_DENSITY;
    for (const form of this.forms) {
      const evergreen = isEvergreen(form.result.params.species);
      form.impostor.uniforms.uDense.value = bare + (full - bare) * (evergreen || this.year === null ? 1 : foliageShare(this.year, false, SPECIES[form.result.params.species].blossom));
      if (evergreen) continue;
      const { materials, depth } = form;
      for (const material of [materials.card, materials.far, depth.card]) setFeature(material, "CF_YEAR", on);
      if (this.year !== null && !form.impostor.uniforms.uBare.value && !this.toBake.some((job) => (job as Job).bare === form)) this.toBake.push(Object.assign(() => this.bake(form, "bare"), { bare: form }));
    }
    this.floor?.setYear(this.year);
  }

  private stepWeather(dt: number, before: number): void {
    const { weather } = this;
    if (!weather) return;
    const h = dt * this.weatherPace;
    const wind = this.currentWindSpeed();
    let load = this.load + ((h * weather.snow) / 24) * (1.25 - this.load);
    load -= h * weather.melt * 0.8 + dt * Math.max(0, wind - 7) * 0.008;
    this.load = Math.min(1, Math.max(0, load));
    this.uniforms.cfLoad.value = this.load;
    this.uniforms.cfRain.value.set(this.clock, before, weather.rain, weather.wet);
    this.floor?.setSnow(weather.snowCover, weather.overcast);
  }

  /** The first directional light of the scene shades the crowns. */
  private findSun(): void {
    if (!this.light?.parent) {
      this.light = null;
      let root: THREE.Object3D = this.object;
      while (root.parent) root = root.parent;
      root.traverse((item) => {
        if (!this.light && (item as THREE.DirectionalLight).isDirectionalLight) this.light = item as THREE.DirectionalLight;
      });
      this.aimed = false;
    }
    if (this.light) {
      const from = this.light.getWorldPosition(new THREE.Vector3()).sub(this.light.target.getWorldPosition(new THREE.Vector3()));
      const turn = this.object.getWorldQuaternion(new THREE.Quaternion()).invert();
      this.uniforms.cfSunward.value.copy(from).applyQuaternion(turn).normalize();
    }
    const at = this.object.worldToLocal(this.focus.clone());
    this.uniforms.cfShade.value.set(at.x, at.z, this.aimed ? this.budget.shadowRange : 0);
  }

  /** Cull, pick levels within the triangle budget, and fill the instance buffers. */
  private choose(camera: THREE.Camera, dt: number): void {
    const { layout, forms, budget, distance, windNow, windBefore } = this;
    const { position, scale, yaw, tree, seed } = layout;
    camera.updateMatrixWorld();
    const toCamera = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, this.object.matrixWorld);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, toCamera), camera.coordinateSystem);
    const eye = new THREE.Vector3().setFromMatrixPosition(toCamera.clone().invert());
    const ortho = (camera as THREE.OrthographicCamera).isOrthographicCamera === true;
    const zoom = camera.projectionMatrix.elements[5] * this.lines * 0.5;
    const ball = new THREE.Sphere();
    const seen: number[] = [];
    for (let i = 0; i < layout.count; i++) {
      const { parts } = forms[tree[i]];
      const [middle, radius] = parts.ball;
      const s = scale[i];
      ball.center.set(position[i * 3], position[i * 3 + 1] + middle * s, position[i * 3 + 2]);
      ball.radius = radius * s;
      distance[i] = ball.center.distanceTo(eye);
      if (frustum.intersectsSphere(ball)) seen.push(i);
    }
    // Near trees first: what they hide is then skipped by the depth test.
    seen.sort((a, b) => distance[a] - distance[b]);

    const pixels = (i: number): number => {
      const { height, crown } = forms[tree[i]].parts;
      return ((height * scale[i]) / (ortho ? 1 : Math.max(0.5, distance[i] - crown[1] * scale[i] * 0.6))) * zoom;
    };
    const detail: TreeDetail = { level: -1, keep: 0, impostor: 1 };
    const pick = (i: number, factor: number): TreeDetail => {
      treeDetail(pixels(i) * factor, budget, detail);
      if (forms[tree[i]].baked.leafy) return detail;
      // No picture of it yet, so the mesh has to do at any distance.
      detail.impostor = 0;
      if (detail.level < 0) detail.level = 2;
      detail.keep = Math.max(detail.keep, SHADOW_KEEP);
      return detail;
    };
    const cost = (factor: number): number => {
      let sum = 0;
      for (const i of seen) {
        const { level } = pick(i, factor);
        if (level >= 0) sum += forms[tree[i]].triangles[level];
        // They are sorted by distance and nearly so by size, so stop once it is clear.
        if (sum > budget.triangles) break;
      }
      return sum;
    };
    const wanted = fitDetail(cost, budget.triangles);
    // A picture of another size is a new start.
    if (this.lines !== this.fitted) this.factor = 0;
    this.fitted = this.lines;
    this.factor = this.factor === 0 ? wanted : this.factor + (wanted - this.factor) * (1 - Math.exp(-dt * 5));
    const { factor } = this;

    for (const { levels, far, shadow } of forms) for (const batch of [...levels, far, shadow]) batch.count = 0;
    const write = (batch: Batch, i: number, keep: number, impostor: number, at = batch.count++): void => {
      const p = i * 3;
      const d = batch.data;
      const o = at * STRIDE;
      d[o] = position[p];
      d[o + 1] = position[p + 1];
      d[o + 2] = position[p + 2];
      d[o + 3] = scale[i];
      d[o + 4] = Math.cos(yaw[i]);
      d[o + 5] = Math.sin(yaw[i]);
      d[o + 6] = seed[i];
      d[o + 7] = keep;
      d[o + 8] = windNow[i];
      d[o + 9] = windBefore[i];
      d[o + 10] = impostor;
    };
    const stats = this.stats;
    stats.visible = seen.length;
    stats.meshes = [0, 0, 0];
    stats.impostors = stats.triangles = stats.drawCalls = stats.shadowTriangles = stats.shadowDrawCalls = 0;
    const near: number[] = [];
    for (const i of seen) {
      const form = forms[tree[i]];
      const { level, keep, impostor } = pick(i, factor);
      if (level >= 0) {
        write(form.levels[level], i, keep, impostor);
        stats.meshes[level]++;
        stats.triangles += form.triangles[level];
      }
      if (impostor > 0) {
        write(form.far, i, keep, impostor);
        stats.impostors++;
        stats.triangles += 2;
      } else near.push(i);
    }
    // Trees without an impostor follow behind the ones that have one. Only reflections draw them.
    const extra = new Map<Form, number>();
    for (const i of near) {
      const form = forms[tree[i]];
      const n = extra.get(form) ?? 0;
      write(form.far, i, 0, 1, form.far.count + n);
      extra.set(form, n + 1);
    }
    if (this.aimed) {
      const { x, y, z } = this.uniforms.cfShade.value;
      for (let i = 0; i < layout.count; i++) {
        const form = forms[tree[i]];
        // Tall trees throw their shadow in from outside.
        if (Math.hypot(position[i * 3] - x, position[i * 3 + 2] - y) > z + form.parts.height * scale[i] * 0.6) continue;
        write(form.shadow, i, SHADOW_KEEP, 0);
        stats.shadowTriangles += form.triangles[2];
      }
    }
    for (const form of forms) {
      for (const batch of [...form.levels, form.far]) {
        batch.commit(batch === form.far ? (extra.get(form) ?? 0) : 0);
        if (batch.count > 0) stats.drawCalls += batch.meshes.length;
      }
      form.shadow.commit(0);
      if (form.shadow.count > 0) stats.shadowDrawCalls += form.shadow.meshes.length;
      for (const mesh of form.shadow.meshes) mesh.geometry.instanceCount = 0;
    }
    stats.drawCalls += (this.floor?.mesh.visible ? 1 : 0) + (this.loose.mesh.visible ? 1 : 0);
  }

  /** Trees in view, triangles and draw calls of the last `update`. */
  getStats(): ForestStats {
    return { ...this.stats, meshes: [...this.stats.meshes], drawCalls: this.stats.drawCalls };
  }

  private measure(): number {
    let bytes = 0;
    const add = (geometry: THREE.BufferGeometry): void => {
      for (const attribute of [...Object.values(geometry.attributes), geometry.index!]) bytes += (attribute as THREE.BufferAttribute).array.byteLength;
    };
    for (const { parts, impostor, levels } of this.forms) {
      for (const geometry of [parts.cards, parts.wood.fine, parts.wood.coarse]) add(geometry);
      bytes += impostor.bytes + levels[0].data.byteLength * (levels.length + 2);
    }
    return bytes + this.kinds.size * ((this.budget.cardTexture ** 2 * 4 * 4) / 3);
  }

  /** Free everything, and take the forest out of the scene. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.object.removeFromParent();
    for (const form of this.forms) for (const batch of [...form.levels, form.far, form.shadow]) batch.dispose();
    for (const item of this.owned) item.dispose();
    this.freeBaker();
    this.renderer = null;
    this.object.clear();
  }
}

type Job = (() => void) & { bare?: Form };

/** Grow a few trees and make a forest out of them. See `forestTrees` to grow them in workers. */
export function createForest(options: ForestOptions = {}): Forest {
  return new Forest(options);
}
