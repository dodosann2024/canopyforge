import * as THREE from "three";
import { BranchTouch } from "../core/branchTouch";
import { place, type Collider, type Place } from "../core/contact";
import { growTree } from "../core/grow";
import {
  createLeafFall,
  detachChance,
  foliageRetention,
  spawnFallingLeaf,
  stepLeafFall,
  type LeafFallOptions,
  type LeafFallState,
} from "../core/leaffall";
import { defaultParams } from "../core/params";
import { EFFECT_BUDGET, QUALITY_BUDGET } from "../core/quality";
import { buildWindRig } from "../core/rig";
import { Rng, hashSeed } from "../core/rng";
import { autumnLean, isEvergreen, wrapYear } from "../core/season";
import { SPECIES } from "../core/species";
import { SwaySolver } from "../core/sway";
import type { GrowResult, Quality, SpeciesId, TreeParams, WindClip } from "../core/types";
import type { WeatherState } from "../core/weather";
import { Wind, type WindSample } from "../core/wind";
import { windSpeedAt } from "../core/windclip";
import { buildFoliage, leafHinge, sprayTemplates, type FoliagePart } from "./foliage";
import { LeafYear } from "./leafYear";
import {
  addVelocity,
  isHardy,
  lookDefines,
  makeDepthMaterial,
  RIG_TEXTURE_WIDTH,
  seasonTints,
  setFeature,
  setupMaterial,
  type LookUniforms,
  type RigUniforms,
  type VelocityUniforms,
} from "./shaders";
import { makeBlossomTexture, makeLeafTexture, speciesBark, type BarkTextures } from "./textures";
import { Bodies, bodyUniforms } from "./touch";
import { TreeCover } from "./treeCover";
import { buildWood, woodLight } from "./wood";

/** Wind for a tree or a forest. Fields that are left out stay as they are. */
export interface WindControl {
  /** Horizontal wind direction in world space. Y is ignored. */
  direction?: THREE.Vector3 | [number, number, number];
  /** Steady wind speed in m/s. Ignored while a curve is playing. */
  strength?: number;
  /** Optional editable gust curve. When set, strength comes from the curve. */
  curve?: WindClip | null;
  /** Curve time in seconds. If omitted, the tree advances the curve itself. */
  time?: number;
  /** Switches the wind off and on without losing the other settings. */
  enabled?: boolean;
}

/** How a tree is drawn. */
export interface TreeRenderOptions {
  /** Level of detail. Defaults to `medium`. */
  quality?: Quality;
  /** Replace the bundled bark. The caller keeps ownership of textures passed here. */
  bark?: BarkTextures;
  /** Also write screen velocity to colour attachment 1, for renderers with motion blur. */
  velocity?: VelocityUniforms;
}

/** Options of `createTree`: a species, any growth parameter, and how to draw it. */
export interface TreeOptions extends Partial<TreeParams>, TreeRenderOptions {
  /** Species preset. Defaults to `sycamore`. */
  species?: SpeciesId;
}

/** Numbers about a tree, for display. */
export interface TreeStats {
  /** Age in years. */
  age: number;
  /** Height in metres. */
  height: number;
  /** Living nodes of the skeleton. */
  nodes: number;
  /** Living branch segments. */
  units: number;
  /** Triangles of trunk, branches and twigs. */
  woodTriangles: number;
  /** Triangles of the leaves. */
  leafTriangles: number;
  /** Leaves on the tree. */
  attachedLeaves: number;
  /** Leaves and petals in the air. */
  fallingLeaves: number;
  /** Time the growth simulation took in milliseconds. */
  growMs: number;
}

/** Playback foliage is split into meshes covering this many years, so only the few in leaf are drawn. */
const PAST_BAND = 4;
/** Years a shoot's last leaf needs to shrink away during playback. */
const PAST_FADE = 0.6;

/**
 * A procedural tree that can be added to an existing Three.js scene.
 * Growth simulation data stays on `result` and does not depend on rendering.
 */
export class Tree {
  /** Add this to your scene. Move, turn or scale it as you like. */
  readonly object = new THREE.Group();
  /** The grown tree it draws. */
  readonly result: GrowResult;
  /** Level of detail it was built with. */
  readonly quality: Quality;
  /** Resolves once the bark images are decoded. The tree can be drawn before that. */
  readonly ready: Promise<void>;

  private readonly sway: SwaySolver;
  private readonly rig: RigUniforms;
  private readonly look: LookUniforms;
  private readonly jointTextures: [THREE.DataTexture, THREE.DataTexture];
  private jointSlot = 0;
  private readonly foliage: FoliagePart[];
  /** Current foliage and the foliage of earlier years. */
  private readonly leafParts: FoliagePart[];
  private readonly past: THREE.Mesh[] = [];
  private readonly pastLeaves: { mesh: THREE.Mesh; from: number; to: number }[] = [];
  private readonly owned: { dispose(): void }[] = [];
  /** Switch each mesh to its share for shadows, and back. */
  private readonly coarse: [() => void, () => void][] = [];
  private readonly trunk: number;
  private readonly hardy: boolean;
  /** Height of the lowest foliage as a share of the tree. */
  private readonly crownBase: number;
  private readonly woodTriangles: number;
  private readonly leafTotal: number;
  /** Leaves in the order they will drop: foliage part, and leaf slot within it. */
  private readonly dropPart: Uint8Array;
  private readonly dropSlot: Uint32Array;
  private dropped = 0;

  private readonly fall: LeafFallState;
  private readonly fallingMesh: THREE.InstancedMesh;
  private readonly leafLength: number;
  private display: "leafy" | "skeleton" = "leafy";
  private season = 0;
  private growthYear: number;
  private growthPlaying = false;
  private growthSpeed = 8;
  private windEnabled = true;
  private readonly windWorld = new THREE.Vector3(1, 0, 0.22).normalize();
  private readonly windLocal = new THREE.Vector3(1, 0, 0);
  private windStrength = 3.2;
  private windCurve: WindClip | null = null;
  private windTime = 0;
  private windTimeExternal = false;
  private wind: Wind | null = null;
  private clock = 0;
  /** Everything below exists only once contact, year mode or weather has been used. */
  private contact: { bodies: Bodies; touch: BranchTouch; texture: THREE.DataTexture } | null = null;
  private readonly makeYear: () => LeafYear;
  private readonly makeCover: () => TreeCover;
  private readonly materials: { leaf: THREE.Material[]; wood: THREE.Material[] };
  private leafYear: LeafYear | null = null;
  private yearSpeed = 0;
  private yearLoop = true;
  private cover: TreeCover | null = null;
  private weather: WeatherState | null = null;
  private weatherPace = 1;
  private disposed = false;

  constructor(result: GrowResult, options: TreeRenderOptions = {}) {
    const quality = options.quality ?? "medium";
    const budget = QUALITY_BUDGET[quality];
    const species = SPECIES[result.params.species];
    const seed = result.params.seed;
    this.result = result;
    this.quality = quality;
    this.trunk = result.skeleton.radius[0];
    this.hardy = isHardy(result.params.species);
    this.crownBase = species.habit?.crownBase ?? 0.28;
    this.growthYear = result.age;
    this.object.name = "CanopyForgeTree";
    this.leafLength = (species.look.leafSize * budget.leafScale) / 0.8;

    const windRig = buildWindRig(result, budget.joints);
    this.sway = new SwaySolver(windRig);
    const joints = (): THREE.DataTexture => floatTexture(this.sway.current, windRig.jointCount * 2);
    this.jointTextures = [joints(), joints()];
    const twigs = new Float32Array(windRig.twigCount * 8);
    for (let t = 0; t < windRig.twigCount; t++) {
      twigs.set(windRig.twigPivot.subarray(t * 4, t * 4 + 4), t * 8);
      twigs.set(windRig.twigDir.subarray(t * 4, t * 4 + 4), t * 8 + 4);
    }
    const twigTexture = floatTexture(twigs, windRig.twigCount * 2);
    this.rig = {
      cfJoints: { value: this.jointTextures[0] },
      cfJointsBefore: { value: this.jointTextures[1] },
      cfTwigs: { value: twigTexture },
      cfClock: { value: new THREE.Vector4(0, 0, result.age + 1, result.age) },
      cfWind: { value: this.windLocal },
      cfYear: { value: new THREE.Vector4(0.5, isEvergreen(result.params.species) ? 1 : 0, autumnLean(result.params.species), 0) },
      cfCover: { value: null },
      cfRain: { value: new THREE.Vector4() },
      cfBlossom: { value: species.blossom ? makeBlossomTexture() : null },
      cfTouch: { value: null },
      ...bodyUniforms(),
    };
    this.look = {
      cfSeason: { value: 0 },
      cfLeafColor: { value: new THREE.Color(...species.look.leaf) },
      cfLeafThrough: { value: new THREE.Color(...species.look.leafThrough) },
      cfPlain: { value: 0 },
      cfSky: { value: new THREE.Color(0.5, 0.55, 0.6) },
    };

    const bark = options.bark ?? speciesBark(result.params.species);
    if (!options.bark) this.owned.push(bark.map, ...(bark.normalMap ? [bark.normalMap] : []));
    this.ready = bark.ready ?? Promise.resolve();
    const leafTexture = makeLeafTexture(result.params.species);
    const view = options.velocity ?? null;
    const woodMaterial = new THREE.MeshStandardMaterial({
      map: bark.map,
      normalMap: bark.normalMap ?? null,
      normalScale: new THREE.Vector2(1.5, 1.5),
      color: new THREE.Color(...species.look.bark),
      roughness: 0.93,
    });
    const leafMaterial = new THREE.MeshStandardMaterial({
      map: leafTexture,
      side: THREE.DoubleSide,
      alphaTest: 0.5,
      alphaToCoverage: true,
      roughness: 0.62,
    });
    setupMaterial(woodMaterial, "wood", this.rig, this.look, view);
    setupMaterial(leafMaterial, "leaf", this.rig, this.look, view);
    const woodDepth = makeDepthMaterial("wood", this.rig, null);
    const leafDepth = makeDepthMaterial("leaf", this.rig, leafTexture);
    const defines = lookDefines(result.params.species);
    for (const material of [woodMaterial, leafMaterial, leafDepth]) material.defines = { ...material.defines, ...defines };
    if (this.rig.cfBlossom.value) this.owned.push(this.rig.cfBlossom.value);
    this.owned.push(...this.jointTextures, twigTexture, leafTexture, woodMaterial, leafMaterial, woodDepth, leafDepth);

    const light = woodLight(result);
    const addWood = (past: boolean): number => {
      const { geometry, triangles, shadowIndices } = buildWood(result, windRig, budget, light, past);
      const mesh = new THREE.Mesh(geometry, woodMaterial);
      mesh.name = past ? "ShedWood" : "Wood";
      mesh.customDepthMaterial = woodDepth;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      mesh.onBeforeShadow = () => geometry.setDrawRange(0, shadowIndices);
      mesh.onAfterShadow = () => geometry.setDrawRange(0, Infinity);
      if (!past) this.coarse.push([mesh.onBeforeShadow as () => void, mesh.onAfterShadow as () => void]);
      this.owned.push(geometry);
      this.object.add(mesh);
      if (past) this.past.push(mesh);
      return triangles;
    };
    this.woodTriangles = addWood(false);
    addWood(true);

    const templates = sprayTemplates(species.look, budget);
    const position = result.skeleton.position;
    this.foliage = buildFoliage(result.shoots, position, windRig, templates, leafMaterial, leafDepth, seed, 1, undefined, species.look.spray);
    const pastFoliage: FoliagePart[] = [];
    const leafLife = (species.habit?.leafYears ?? 2) + PAST_FADE;
    for (let year = 0; year <= result.age; year += PAST_BAND) {
      const band = buildFoliage(result.pastShoots, position, windRig, templates, leafMaterial, leafDepth, seed + 1, 1, [year, year + PAST_BAND], species.look.spray);
      for (const { mesh } of band) this.pastLeaves.push({ mesh, from: year, to: year + PAST_BAND + leafLife });
      pastFoliage.push(...band);
    }
    this.leafParts = [...this.foliage, ...pastFoliage];
    for (const part of this.leafParts) {
      const { geometry } = part.mesh;
      // Stalks are too thin to matter in a shadow map unless the tree is bare.
      const count = part.shoots.length;
      part.mesh.onBeforeShadow = () => {
        geometry.instanceCount = Math.ceil(count * budget.shadowShare);
        if (this.display === "leafy" && !this.leafYear?.bare) geometry.setDrawRange(part.template.stalkIndices, Infinity);
      };
      part.mesh.onAfterShadow = () => {
        geometry.instanceCount = count;
        this.setLeafRange(part);
      };
      if (this.foliage.includes(part)) this.coarse.push([part.mesh.onBeforeShadow as () => void, part.mesh.onAfterShadow as () => void]);
      this.owned.push(geometry);
      this.object.add(part.mesh);
    }
    for (const part of this.foliage) part.life.setUsage(THREE.DynamicDrawUsage);

    let total = 0;
    for (const part of this.foliage) total += part.shoots.length * part.template.leaves;
    this.leafTotal = total;
    this.dropPart = new Uint8Array(total);
    this.dropSlot = new Uint32Array(total);
    this.shuffleDropOrder(new Rng(hashSeed(seed, 557)));

    this.fall = createLeafFall({ seed: seed + 3 });
    this.fallingMesh = this.makeFallingMesh(leafTexture, view);
    this.object.add(this.fallingMesh);
    this.materials = { leaf: [leafMaterial, leafDepth], wood: [woodMaterial, woodDepth] };
    const effects = EFFECT_BUDGET[quality];
    this.makeYear = () =>
      new LeafYear({
        foliage: this.foliage,
        sway: this.sway,
        species: result.params.species,
        seed,
        budget: effects,
        leafLength: this.leafLength,
        green: species.look.leaf,
        map: leafTexture,
        view,
      });
    this.makeCover = () => {
      const { count, death } = result.skeleton;
      const nodes = Int32Array.from({ length: count }, (_, i) => i).filter((i) => death[i] === Infinity);
      return new TreeCover({ sway: this.sway, foliage: this.foliage, position, nodes, seed, budget: effects, velocity: view !== null });
    };
    this.applyGrowth(result.age);
    this.setDisplay("leafy");
  }

  /** Same as `createTree`. */
  static create(options: TreeOptions = {}): Tree {
    const { quality, bark, velocity, ...params } = options;
    const species = options.species ?? "sycamore";
    return new Tree(growTree({ ...defaultParams(species), ...params, species }), { quality, bark, velocity });
  }

  /** Build from a result that was grown elsewhere, for example in a worker. */
  static fromResult(result: GrowResult, options: Quality | TreeRenderOptions = {}): Tree {
    return new Tree(result, typeof options === "string" ? { quality: options } : options);
  }

  /** Age, height, and numbers of triangles and leaves. */
  getStats(): TreeStats {
    let leafTriangles = 0;
    if (this.display === "leafy") {
      for (const { mesh, shoots } of this.foliage) {
        leafTriangles += ((mesh.geometry.index!.count - mesh.geometry.drawRange.start) / 3) * shoots.length;
      }
    }
    return {
      age: this.result.age,
      height: this.result.height,
      nodes: this.result.nodeCount,
      units: this.result.unitCount,
      woodTriangles: this.woodTriangles,
      leafTriangles,
      attachedLeaves: this.leafTotal - (this.leafYear?.dropped ?? this.dropped),
      fallingLeaves: this.leafYear?.airborne ?? this.fall.leaves.length,
      growMs: this.result.growMs,
    };
  }

  /** Show the tree with its leaves or as a bare skeleton. */
  setDisplay(mode: "leafy" | "skeleton"): void {
    this.display = mode;
    const leafy = mode === "leafy";
    this.look.cfPlain.value = leafy ? 0 : 1;
    this.fallingMesh.visible = leafy && !this.leafYear;
    for (const part of this.leafParts) this.setLeafRange(part);
  }

  /** Leaf stalks come first in the index buffer, so a bare tree keeps its finest twigs. */
  private setLeafRange({ mesh, template }: FoliagePart): void {
    if (this.display === "skeleton" || this.leafYear?.bare) mesh.geometry.setDrawRange(0, template.stalkIndices);
    else mesh.geometry.setDrawRange(QUALITY_BUDGET[this.quality].stalks || (this.leafYear && this.leafYear.share < 0.6) ? 0 : template.stalkIndices, Infinity);
  }

  /** Show the tree at an age in years. Fractions are fine. */
  setGrowthTime(year: number): void {
    this.growthPlaying = false;
    this.applyGrowth(year);
  }

  /** Play growth from a seedling to the full age. */
  playGrowth(yearsPerSecond = 8): void {
    this.growthSpeed = yearsPerSecond;
    this.growthPlaying = true;
    this.applyGrowth(0);
  }

  /** Free the shed branches and earlier foliage that only growth playback draws. The finished tree is unaffected. */
  releasePlayback(): void {
    // Spray templates are shared with the living foliage, so detach them before freeing the rest.
    for (const { mesh, template } of this.leafParts.slice(this.foliage.length)) {
      for (const name of Object.keys(template.geometry.attributes)) mesh.geometry.deleteAttribute(name);
      mesh.geometry.setIndex(null);
    }
    for (const mesh of [...this.past, ...this.pastLeaves.map((part) => part.mesh)]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      this.owned.splice(this.owned.indexOf(mesh.geometry), 1);
    }
    this.past.length = 0;
    this.pastLeaves.length = 0;
    this.leafParts.length = this.foliage.length;
  }

  /** Age that is shown right now, in years. */
  get growthProgress(): number {
    return this.growthYear;
  }

  /** Whether growth is playing. */
  get isGrowing(): boolean {
    return this.growthPlaying;
  }

  /** Set direction and speed of the wind, or a gust curve, or let the tree follow a `Wind` that the whole scene shares. */
  setWind(control: WindControl | Wind): void {
    this.wind = control instanceof Wind ? control : null;
    if (control instanceof Wind) return;
    if (control.enabled !== undefined) this.windEnabled = control.enabled;
    if (control.direction) {
      const [x, , z] = Array.isArray(control.direction) ? control.direction : control.direction.toArray();
      this.windWorld.set(x, 0, z);
      if (this.windWorld.lengthSq() < 1e-6) this.windWorld.set(1, 0, 0);
      this.windWorld.normalize();
    }
    if (control.strength !== undefined) this.windStrength = Math.max(0, control.strength);
    if (control.curve !== undefined) this.windCurve = control.curve;
    if (control.time !== undefined) {
      this.windTime = control.time;
      this.windTimeExternal = true;
    }
  }

  /**
   * Wind velocity in m/s at a place in world space, as the branches there feel it.
   * @param position place in world space
   * @param time seconds on the clock of the shared `Wind`; without one the tree only knows the present
   * @param out object that receives x, y and z, such as a `THREE.Vector3`; by default a new one
   */
  sampleWind<T extends WindSample = WindSample>(position: Place, time?: number, out: T = { x: 0, y: 0, z: 0 } as T): T {
    if (this.wind) return this.wind.sample(position, time, out);
    const { x, y, z } = this.object.worldToLocal(new THREE.Vector3(...place(position)));
    const speed = this.sway.windAt(x, y, z);
    out.x = this.windWorld.x * speed;
    out.y = 0;
    out.z = this.windWorld.z * speed;
    return out;
  }

  /**
   * Spheres and capsules that push branches and leaves aside. They are read on every `update`,
   * so move them as you like. An empty list only gets the tree ready, which avoids a short
   * pause when the first one is added.
   */
  addColliders(colliders: Iterable<Collider>): void {
    this.touchable().bodies.add(colliders);
  }

  /** Take colliders away again, by default all of them. Branches that were held swing back. */
  removeColliders(colliders?: Iterable<Collider>): void {
    this.contact?.bodies.remove(colliders);
  }

  /**
   * Hit the tree. Everything near the place is knocked aside and swings back.
   * @param point place in world space
   * @param impulse direction and strength in newton seconds, in world space; a thrown ball has about 10, a tackle 300
   * @param radius how far around the place it acts in metres
   */
  push(point: Place, impulse: Place, radius = 0.8): void {
    const { touch } = this.touchable();
    this.object.updateWorldMatrix(true, false);
    const shrink = 1 / this.object.matrixWorld.getMaxScaleOnAxis();
    const at = this.object.worldToLocal(new THREE.Vector3(...place(point)));
    const turn = this.object.getWorldQuaternion(new THREE.Quaternion()).invert();
    const hit = new THREE.Vector3(...place(impulse)).applyQuaternion(turn);
    touch.push(at.x, at.y, at.z, hit.x, hit.y, hit.z, radius * shrink);
  }

  private touchable(): NonNullable<Tree["contact"]> {
    if (!this.contact) {
      const touch = new BranchTouch(this.sway);
      const texture = floatTexture(new Float32Array(0), this.sway.rig.twigCount * 2);
      this.contact = { bodies: new Bodies(this.rig), touch, texture };
      this.sway.touch = touch;
      this.rig.cfTouch.value = texture;
      this.owned.push(texture);
      for (const material of [...this.materials.leaf, ...this.materials.wood]) setFeature(material, "CF_TOUCH", true);
    }
    return this.contact;
  }

  private stepContact(): void {
    if (!this.contact) return;
    const { bodies, touch } = this.contact;
    const grown = this.growthYear >= this.result.age;
    bodies.update(this.object, (body) => (grown ? touch.distance(body) : Infinity));
    touch.bodies = bodies.near;
    touch.begin();
  }

  private uploadContact(): void {
    if (!this.contact?.touch.moving) return;
    const { touch, texture } = this.contact;
    const data = texture.image.data as unknown as Float32Array;
    for (let i = 4; i < touch.turned.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        data[i * 2 + c] = touch.turned[i + c];
        data[i * 2 + 4 + c] = touch.before[i + c];
      }
    }
    texture.needsUpdate = true;
  }

  /** 0 summer, 1 late autumn. Only tints; leaves come off through leaf fall. Spruce, palm and boxwood stay as they are. */
  setSeason(season: number): void {
    this.season = Math.min(1, Math.max(0, season));
    this.look.cfSeason.value = this.hardy ? 0 : this.season;
  }

  /** The value last given to `setSeason`. */
  getSeason(): number {
    return this.season;
  }

  /** Change how leaves come off while no time of year is set. */
  setLeafFall(options: Partial<LeafFallOptions>): void {
    this.fall.options = { ...this.fall.options, ...options, maxAirborne: this.fall.options.maxAirborne };
  }

  /** Put every leaf back on the tree and clear fallen leaves. */
  regrowFoliage(): void {
    for (const part of this.foliage) {
      const all = 2 ** part.template.leaves - 1;
      const life = part.life.array as Float32Array;
      for (let i = 2; i < life.length; i += 4) life[i] = all;
      part.life.needsUpdate = true;
    }
    this.dropped = 0;
    this.fall.leaves.length = 0;
    this.fall.detached = 0;
    this.setSeason(0);
  }

  /** Remove leaves at once until the attached share matches the current season. */
  defoliateToSeason(): void {
    if (this.hardy) return;
    const keep = this.fall.options.mode === "autumn" ? foliageRetention(this.season) : 1;
    this.dropLeaves(this.leafTotal - this.dropped - Math.round(keep * this.leafTotal), this.currentWindSpeed());
  }

  /**
   * Show the tree at a time of year, 0 for 1 January to 1 for 31 December: buds,
   * growing leaves, autumn colour, leaf fall, bare winter branches. Small steps
   * let leaves fall one by one; larger ones jump. `null` ends the mode and gives
   * the tree its summer leaves back. While it is on, `setSeason` and
   * `setLeafFall` have no effect.
   */
  setYear(time: number | null): void {
    this.yearSpeed = 0;
    this.applyYear(time);
  }

  /** Current time of year, or null when the mode is off. */
  getYear(): number | null {
    return this.leafYear?.time ?? null;
  }

  /**
   * Let the year run by itself.
   * @param seconds length of one year
   */
  playYear(seconds = 60, { from = this.leafYear?.time ?? 0.12, loop = true }: { from?: number; loop?: boolean } = {}): void {
    this.applyYear(from);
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

  /**
   * Rain, snow and wetness acting on this tree. `Weather` calls this for every
   * tree it knows; call it yourself to drive a tree from your own weather.
   * The object is read on every update. `null` clears the tree at once.
   */
  setWeather(state: WeatherState | null, { pace = 1, sky, light }: { pace?: number; sky?: THREE.Color; light?: THREE.Color } = {}): void {
    this.weather = state;
    this.weatherPace = pace;
    if (state && !this.cover) {
      this.cover = this.makeCover();
      this.rig.cfCover.value = this.cover.texture;
      this.object.add(this.cover.object);
    } else if (!state && this.cover) {
      this.cover.dispose();
      this.cover = null;
      this.rig.cfCover.value = null;
      this.rig.cfRain.value.set(0, 0, 0, 0);
    }
    for (const material of [...this.materials.leaf, ...this.materials.wood]) setFeature(material, "CF_WEATHER", state !== null);
    if (sky) this.look.cfSky.value.copy(sky);
    if (light) this.cover?.setLight(light);
  }

  /** Mean snow load on the branches, 0..1. */
  get snowLoad(): number {
    return this.cover?.cover.mean ?? 0;
  }

  /** Put a snow load on every branch at once, 0..1. Needs `setWeather` first. */
  setSnowLoad(load: number): void {
    this.cover?.cover.fill(load);
  }

  private applyYear(time: number | null): void {
    if (time === null) {
      if (!this.leafYear) return;
      this.leafYear.dispose();
      this.leafYear = null;
      this.sway.foliage = 1;
      this.regrowFoliage();
    } else {
      if (!this.leafYear) {
        this.regrowFoliage();
        this.leafYear = this.makeYear();
        this.object.add(this.leafYear.loose.object);
      }
      this.leafYear.set(time);
      this.rig.cfYear.value.x = this.leafYear.time;
    }
    for (const material of this.materials.leaf) setFeature(material, "CF_YEAR", time !== null);
    this.setDisplay(this.display);
  }

  private stepYear(dt: number, speed: number): void {
    const year = this.leafYear;
    if (!year) return;
    if (this.yearSpeed > 0) {
      let next = year.time + dt * this.yearSpeed;
      if (!this.yearLoop && next >= 1) {
        next = 0.9999;
        this.yearSpeed = 0;
      }
      year.set(wrapYear(next));
      this.rig.cfYear.value.x = year.time;
    }
    const visible = this.display === "leafy" && !this.growthPlaying && this.growthYear >= this.result.age;
    year.step(dt, this.windLocal.x, this.windLocal.z, speed, this.weather, visible);
    // Bare twigs still catch some wind.
    this.sway.foliage = 0.3 + 0.7 * year.share;
    for (const part of this.leafParts) this.setLeafRange(part);
  }

  private stepWeather(dt: number, speed: number, before: number): void {
    const { cover, weather } = this;
    if (!cover || !weather) return;
    const visible = !this.growthPlaying && this.growthYear >= this.result.age;
    const foliage = this.display === "skeleton" ? 0 : (this.leafYear?.share ?? 1);
    cover.step(dt, this.windLocal.x, this.windLocal.z, speed, weather, foliage, this.weatherPace, visible);
    this.rig.cfRain.value.set(this.clock, before, weather.rain, weather.wet);
  }

  /**
   * Advance growth, wind, leaves and seasons. Call it once per frame.
   * @param dt seconds since the last frame
   * @param time running clock in seconds; by default the tree keeps its own
   */
  update(dt: number, time = this.clock + dt): void {
    if (this.disposed) return;
    const step = Math.min(Math.max(dt, 0), 0.25);
    const before = this.clock;
    this.clock = time;
    if (this.growthPlaying) {
      const next = this.growthYear + step * this.growthSpeed;
      this.applyGrowth(next);
      if (next >= this.result.age) this.growthPlaying = false;
    }
    if (this.windCurve && !this.windTimeExternal) {
      this.windTime += step;
      if (this.windCurve.loop) this.windTime %= this.windCurve.duration;
    }
    this.updateWindDirection();
    const speed = this.currentWindSpeed();
    // A sapling has little sail and little lever.
    const size = this.growthYear / this.result.age;
    this.stepContact();
    this.sway.step(step, speed, size * size);
    this.uploadJoints();
    this.uploadContact();
    this.stepWeather(step, speed, before);
    if (this.leafYear) this.stepYear(step, speed);
    else this.updateLeafFall(step, speed);
  }

  /** Wind speed right now in m/s. */
  currentWindSpeed(): number {
    if (this.wind) return this.wind.gustAt(this.object.matrixWorld.elements[12], this.object.matrixWorld.elements[14]);
    if (!this.windEnabled) return 0;
    if (this.windCurve) return windSpeedAt(this.windCurve, this.windTime);
    return this.windStrength;
  }

  /** Horizontal unit vector the wind blows toward, in world space. */
  get windDirection(): Readonly<THREE.Vector3> {
    return this.windWorld;
  }

  /** @internal Draw only what matters in a shadow or a rippled reflection: thick wood and the outer leaves. */
  setCoarse(on: boolean): void {
    for (const [begin, end] of this.coarse) (on ? begin : end)();
  }

  /** Rough extent of the crown in world space, for sheltering what is below it. */
  crown(): { centre: THREE.Vector3; radius: number; half: number; density: number; foot: THREE.Vector3 } {
    const { bounds, height } = this.result;
    const grown = this.growthYear / this.result.age;
    const scale = this.object.getWorldScale(new THREE.Vector3()).y * grown;
    const base = height * this.crownBase;
    const centre = this.object.localToWorld(new THREE.Vector3((bounds.minX + bounds.maxX) / 2, (base + height) / 2, (bounds.minZ + bounds.maxZ) / 2).multiplyScalar(grown));
    const { x, z } = this.object.getWorldPosition(new THREE.Vector3());
    const foot = new THREE.Vector3(x, z, Math.max(0.02, this.trunk * scale));
    return { centre, foot, radius: Math.max(0.1, ((bounds.maxX - bounds.minX + bounds.maxZ - bounds.minZ) / 4) * scale), half: Math.max(0.1, ((height - base) / 2) * scale), density: this.display === "skeleton" ? 0.12 : 0.12 + 0.78 * (this.leafYear?.share ?? 1) };
  }

  /** Skeleton node positions after the latest wind step, xyz in tree space. */
  nodePositions(): Float32Array {
    const s = this.result.skeleton;
    const { nodeJoint, nodeTwig } = this.sway.rig;
    const out = new Float32Array(s.count * 3);
    for (let i = 0; i < s.count; i++) {
      out.set(this.sway.pointAt(nodeJoint[i], nodeTwig[i], s.position[i * 3], s.position[i * 3 + 1], s.position[i * 3 + 2]), i * 3);
    }
    return out;
  }

  /** Free geometry, materials and textures, and take the tree out of the scene. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.object.removeFromParent();
    for (const item of this.owned) item.dispose();
    this.fallingMesh.dispose();
    this.leafYear?.dispose();
    this.cover?.dispose();
    this.object.clear();
  }

  private applyGrowth(year: number): void {
    const { age } = this.result;
    this.growthYear = Math.max(0, Math.min(age, year));
    // The last shoots appear in the final year and need a little longer to unfold.
    this.rig.cfClock.value.z = this.growthYear * (1 + 1 / age);
    const finished = this.growthYear >= age;
    for (const mesh of this.past) mesh.visible = !finished;
    const clock = this.rig.cfClock.value.z;
    for (const { mesh, from, to } of this.pastLeaves) mesh.visible = !finished && clock >= from && clock < to;
  }

  private updateWindDirection(): void {
    this.object.updateWorldMatrix(true, false);
    const { wind } = this;
    if (wind) {
      this.windWorld.set(wind.direction.x, 0, wind.direction.z);
      const e = this.object.matrixWorld.elements;
      this.sway.air = (x, y, z) => wind.flowAt(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    } else this.sway.air = null;
    const turn = this.object.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.windLocal.copy(this.windWorld).applyQuaternion(turn).setY(0).normalize();
    this.sway.setDirection(this.windLocal.x, this.windLocal.z);
  }

  /** The two textures take turns, so last frame's pose needs no second upload. */
  private uploadJoints(): void {
    this.rig.cfJointsBefore.value = this.jointTextures[this.jointSlot];
    this.jointSlot = 1 - this.jointSlot;
    const texture = this.jointTextures[this.jointSlot];
    (texture.image.data as unknown as Float32Array).set(this.sway.current);
    texture.needsUpdate = true;
    this.rig.cfJoints.value = texture;
    this.rig.cfClock.value.x = this.sway.flow;
    this.rig.cfClock.value.y = this.sway.previousFlow;
  }

  private shuffleDropOrder(rng: Rng): void {
    let at = 0;
    this.foliage.forEach((part, p) => {
      for (let i = 0; i < part.shoots.length * part.template.leaves; i++) {
        this.dropPart[at] = p;
        this.dropSlot[at++] = i;
      }
    });
    for (let i = at - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [this.dropPart[i], this.dropPart[j]] = [this.dropPart[j], this.dropPart[i]];
      [this.dropSlot[i], this.dropSlot[j]] = [this.dropSlot[j], this.dropSlot[i]];
    }
  }

  private updateLeafFall(dt: number, speed: number): void {
    if (!this.growthPlaying && this.growthYear >= this.result.age && this.display === "leafy" && this.fall.options.enabled && !this.hardy) {
      const attached = this.leafTotal - this.dropped;
      const expected = attached * detachChance(this.fall.options, speed, this.season, dt);
      let count = Math.floor(expected) + (this.fall.rng.next() < expected % 1 ? 1 : 0);
      if (this.fall.options.mode === "autumn") {
        const surplus = attached - Math.round(foliageRetention(this.season) * this.leafTotal);
        count = Math.max(count, Math.min(surplus, Math.ceil(this.leafTotal * dt * 0.02 * this.fall.options.rate)));
      }
      this.dropLeaves(count, speed);
    }
    stepLeafFall(this.fall, dt, this.windLocal.x, this.windLocal.z, speed, this.clock);
    this.syncFallingMesh();
  }

  private dropLeaves(count: number, speed: number): void {
    const end = Math.min(this.leafTotal, this.dropped + Math.max(0, count));
    const shown = this.fall.options.maxAirborne;
    const touched = new Set<FoliagePart>();
    for (; this.dropped < end; this.dropped++) {
      const part = this.foliage[this.dropPart[this.dropped]];
      const slot = this.dropSlot[this.dropped];
      const leaf = slot % part.template.leaves;
      const i = Math.floor(slot / part.template.leaves);
      (part.life.array as Float32Array)[i * 4 + 2] -= 2 ** leaf;
      touched.add(part);
      if (end - this.dropped > shown) continue;
      // Leave from exactly where the shader is drawing the hinge right now.
      const [x, y, z] = leafHinge(part, i, leaf, this.sway);
      spawnFallingLeaf(this.fall, x, y, z, this.leafLength * part.mesh.geometry.attributes.iPlace.getW(i), this.windLocal.x, this.windLocal.z, speed, this.season);
    }
    for (const part of touched) part.life.needsUpdate = true;
  }

  private makeFallingMesh(map: THREE.Texture, view: VelocityUniforms | null): THREE.InstancedMesh {
    const geometry = new THREE.PlaneGeometry(0.8, 1);
    const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 });
    if (view) addVelocity(material, view);
    this.owned.push(geometry, material);
    const mesh = new THREE.InstancedMesh(geometry, material, this.fall.options.maxAirborne);
    mesh.name = "FallingLeaves";
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return mesh;
  }

  private syncFallingMesh(): void {
    const mesh = this.fallingMesh;
    const leaves = this.fall.leaves;
    mesh.count = Math.min(leaves.length, this.fall.options.maxAirborne);
    if (mesh.count === 0) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const color = new THREE.Color();
    const [gold, rust] = seasonTints(this.result.params.species) ?? [[0.56, 0.34, 0.045], [0.36, 0.105, 0.022]];
    const autumn = [new THREE.Color(...gold), new THREE.Color(...rust), new THREE.Color(0.14, 0.06, 0.024)];
    for (let i = 0; i < mesh.count; i++) {
      const leaf = leaves[i];
      const tone = (leaf.phase / (Math.PI * 2)) * 0.6;
      m.compose(p.set(leaf.x, leaf.y, leaf.z), q.setFromEuler(e.set(leaf.pitch, leaf.yaw, leaf.roll, "YXZ")), s.setScalar(leaf.scale));
      mesh.setMatrixAt(i, m);
      const t = Math.min(1.99, Math.max(0, leaf.tint * 1.5 - 0.4 + tone));
      color.copy(autumn[Math.floor(t)]).lerp(autumn[Math.floor(t) + 1], t % 1);
      if (leaf.tint < 0.25) color.lerp(this.look.cfLeafColor.value, 1 - leaf.tint * 4);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}

/** Grow a tree and make it ready to draw. Takes up to a few seconds; see `Tree.fromResult` to grow it in a worker. */
export function createTree(options: TreeOptions = {}): Tree {
  return Tree.create(options);
}

function floatTexture(source: Float32Array, texels: number): THREE.DataTexture {
  const rows = Math.max(1, Math.ceil(texels / RIG_TEXTURE_WIDTH));
  const data = new Float32Array(RIG_TEXTURE_WIDTH * rows * 4);
  data.set(source);
  const texture = new THREE.DataTexture(data, RIG_TEXTURE_WIDTH, rows, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}
