import * as THREE from "three";
import { EFFECT_BUDGET } from "../core/quality";
import type { Quality } from "../core/types";
import { WeatherModel, type WeatherOptions, type WeatherState } from "../core/weather";
import { Curtain } from "./curtain";
import { GroundMirror } from "./mirror";
import { Precipitation, precipitationUniforms, setShelters, Splashes, type Shelter } from "./precipitation";
import { makeRelief } from "./relief";
import type { VelocityUniforms } from "./shaders";
import { dressGround, makeSnowBlanket, undressGround, type GroundUniforms } from "./weatherGround";

/** Options of `createWeather`. */
export interface WeatherSceneOptions extends Partial<WeatherOptions> {
  /** Sets how many flakes and drops are drawn. */
  quality?: Quality;
  /** Set when the scene is drawn into a target with a velocity attachment. */
  velocity?: boolean | VelocityUniforms;
}

/** Colours the weather borrows from the scene around it, in linear light. */
export interface WeatherLight {
  /** Sky just above the horizon. */
  low: THREE.Color;
  /** Sky overhead. */
  high: THREE.Color;
  /** Light that falls on flakes, drops and clumps. */
  ambient: THREE.Color;
}

/** What the weather needs from whatever it acts on. `Tree` and `Forest` both provide it. */
export interface WeatherSubject {
  /** Horizontal unit vector the wind blows toward. */
  readonly windDirection: Readonly<THREE.Vector3>;
  /** Wind speed in m/s. */
  currentWindSpeed(): number;
  /** Called with the current state while there is any weather, and with null once it is over. */
  setWeather(state: WeatherState | null, options?: { pace?: number; sky?: THREE.Color; light?: THREE.Color }): void;
  /** Mean snow load on the branches, 0..1. */
  readonly snowLoad: number;
  /** Put a snow load on every branch at once. */
  setSnowLoad(load: number): void;
  /** Draw less detail while `on`, for reflections. */
  setCoarse(on: boolean): void;
  /** Extent of the crown. The ground below it stays drier and holds less snow. */
  crown?(): Shelter;
  /** Point on the ground that rain and snow gather around when there is no single crown. */
  readonly lookingAt?: Readonly<THREE.Vector3>;
}

/**
 * Rain and snow for a scene with trees. Add `object` to the scene, `add` the
 * trees or forests, and call `update` once per frame before updating the trees.
 */
export class Weather {
  /** Add this to your scene. */
  readonly object = new THREE.Group();
  /** Colours borrowed from your scene. Change them in place when your sky changes. */
  readonly light: WeatherLight = { low: new THREE.Color(0.55, 0.6, 0.66), high: new THREE.Color(0.38, 0.43, 0.5), ambient: new THREE.Color(0.8, 0.84, 0.9) };
  private readonly model = new WeatherModel();
  private readonly trees = new Set<WeatherSubject>();
  private readonly shared = precipitationUniforms();
  private readonly ground: GroundUniforms;
  private readonly velocity: boolean;
  private readonly view: VelocityUniforms | null;
  /** The view was not handed in, so it has to be recorded here. */
  private readonly ownView: boolean;
  private readonly grounds = new Set<THREE.Material>();
  private readonly rainLight = new THREE.Color();
  private snow!: Precipitation;
  private rain!: Precipitation;
  private splashes!: Splashes;
  private rainFar!: Curtain;
  private snowFar!: Curtain;
  private blanket!: ReturnType<typeof makeSnowBlanket>;
  private mirror: GroundMirror | null = null;
  private mirrorSize = 0;
  private readonly wind = new THREE.Vector3();
  private readonly windMean = new THREE.Vector3();
  private asleep = true;

  constructor({ quality = "medium", velocity = false, ...options }: WeatherSceneOptions = {}) {
    this.velocity = velocity !== false;
    this.ownView = velocity === true;
    this.view = velocity === true ? { cfViewBefore: { value: new THREE.Matrix4() } } : velocity || null;
    this.object.name = "CanopyForgeWeather";
    this.ground = {
      ...this.shared,
      uGround: { value: new THREE.Vector4() },
      uSlant: { value: new THREE.Vector2() },
      uSkyLow: { value: this.light.low },
      uSkyHigh: { value: this.light.high },
      uCrown: { value: new THREE.Color(0.035, 0.045, 0.03) },
      uRelief: { value: makeRelief() },
      uMirror: { value: null },
      uMirrorMatrix: { value: new THREE.Matrix4() },
    };
    this.setQuality(quality);
    this.set(options);
  }

  /** Change how many flakes and drops are drawn. */
  setQuality(quality: Quality): void {
    for (const part of [this.snow, this.rain, this.splashes, this.rainFar, this.snowFar]) part?.dispose();
    this.dropBlanket();
    this.dropMirror();
    const budget = EFFECT_BUDGET[quality];
    this.snow = new Precipitation("snow", budget.flakes, this.shared, this.velocity);
    this.rain = new Precipitation("rain", budget.drops, this.shared, this.velocity);
    this.splashes = new Splashes(budget.splashes, this.shared, this.velocity);
    const layers = quality === "mobile" ? 1 : 2;
    this.rainFar = new Curtain("rain", layers, this.velocity);
    this.snowFar = new Curtain("snow", layers, this.velocity);
    this.blanket = makeSnowBlanket(this.ground, budget.blanket, this.view);
    if (this.ownView) {
      const { value } = this.view!.cfViewBefore;
      this.blanket.onAfterRender = (_renderer, _scene, camera) => value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    }
    this.mirrorSize = budget.mirror;
    this.object.add(this.snow.mesh, this.rain.mesh, this.splashes.mesh, this.rainFar.mesh, this.snowFar.mesh, this.blanket);
  }

  /** Change what falls. Everything follows gradually. */
  set(options: Partial<WeatherOptions>): void {
    this.model.set(options);
    if (!this.model.idle) this.asleep = false;
  }

  /** What was asked for. */
  get options(): Readonly<WeatherOptions> {
    return this.model.options;
  }

  /** Current rain, snow, wetness, puddles, snow cover and so on. */
  get state(): Readonly<WeatherState> {
    return this.model.state;
  }

  /** Nothing is falling, wet or white. */
  get idle(): boolean {
    return this.asleep;
  }

  /** Let the weather act on a tree or a forest. */
  add(tree: WeatherSubject): void {
    this.trees.add(tree);
    if (!this.asleep) this.dress(tree);
  }

  /** Stop acting on a tree or a forest, and clear it. */
  remove(tree: WeatherSubject): void {
    if (this.trees.delete(tree)) tree.setWeather(null);
  }

  /** Let a ground material get wet, hold puddles and gather snow. The ground should lie at height 0. */
  addGround(material: THREE.Material): void {
    dressGround(material, this.ground);
    this.grounds.add(material);
  }

  /** Give a ground material its dry look back. Afterwards it can be added to another `Weather`. */
  removeGround(material: THREE.Material): void {
    if (this.grounds.delete(material)) undressGround(material);
  }

  /**
   * Draw what the puddles reflect. Optional: call it before drawing the scene,
   * after `update`. It does nothing while there are no puddles. Without it,
   * puddles show the sky and a rough outline of the trees.
   */
  renderReflections(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.asleep || this.grounds.size === 0 || this.model.state.puddles < 0.06) return;
    this.mirror ??= new GroundMirror(this.mirrorSize);
    // The camera down there must not look at the ground from below, nor draw the picture into itself.
    const shown: THREE.Object3D[] = [this.object];
    scene.traverseVisible((item) => {
      const { material } = item as THREE.Mesh;
      if (material && !Array.isArray(material) && this.grounds.has(material)) shown.push(item);
    });
    const visible = shown.map((item) => item.visible);
    for (const item of shown) item.visible = false;
    for (const tree of this.trees) tree.setCoarse(true);
    const drawn = this.mirror.render(renderer, scene, camera);
    for (const tree of this.trees) tree.setCoarse(false);
    shown.forEach((item, i) => (item.visible = visible[i]));
    if (!drawn || this.ground.uMirror.value) return;
    this.ground.uMirror.value = this.mirror.texture;
    this.ground.uMirrorMatrix.value = this.mirror.matrix;
    this.setMirrored(true);
  }

  /** Jump to a state, for example `{ snowCover: 0.8 }`. Branches take the same snow load. */
  reset(state: Partial<WeatherState> = {}): void {
    this.model.reset(state);
    this.asleep = this.model.idle;
    if (this.asleep) {
      this.sleep();
      return;
    }
    for (const tree of this.trees) {
      this.dress(tree);
      tree.setSnowLoad(this.model.state.snowCover);
    }
  }

  /** Advance the weather by `dt` seconds. Call it once per frame before updating trees and forests. */
  update(dt: number, camera: THREE.Camera): void {
    if (this.asleep) return;
    const h = Math.min(Math.max(dt, 0), 0.25);
    const state = this.model.step(h);
    this.shared.uTime.value += h;
    const first = this.trees.values().next().value;
    this.wind.set(0, 0, 0);
    if (first) this.wind.copy(first.windDirection).multiplyScalar(first.currentWindSpeed());
    // Drops need a moment to pick up a gust.
    this.windMean.lerp(this.wind, 1 - Math.exp(-h * 2.5));

    const focus = new THREE.Vector3();
    const shelters: Shelter[] = [];
    let wide: Readonly<THREE.Vector3> | undefined;
    for (const tree of this.trees) {
      if (tree.crown) shelters.push(tree.crown());
      wide ??= tree.lookingAt;
    }
    let reach = 12;
    if (shelters.length > 0) {
      for (const s of shelters) focus.add(s.centre);
      focus.divideScalar(shelters.length);
      for (const s of shelters) reach = Math.max(reach, s.centre.distanceTo(focus) + s.radius * 1.7);
    }
    // A forest has no middle that matters. Whole metres keep the snow from sliding along with the camera.
    if (wide) focus.set(Math.round(wide.x), 0, Math.round(wide.z));
    setShelters(this.shared, shelters);
    this.snow.step(h, state.snow, this.windMean, focus, camera, this.light.ambient);
    // Drops gather the light of the whole sky, so they are hardly brighter than it.
    this.rainLight.copy(this.light.low).lerp(this.light.ambient, 0.25);
    this.rain.step(h, state.rain, this.windMean, focus, camera, this.rainLight);
    this.rainFar.step(h, state.rain, this.rain.velocity, focus, camera, this.light.low);
    this.snowFar.step(h, state.snow, this.snow.velocity, focus, camera, this.light.ambient);
    this.blanket.visible = this.grounds.size > 0 && state.snowCover > 0.004;
    this.blanket.position.set(focus.x, 0, focus.z);
    const v = this.rain.velocity;
    this.ground.uSlant.value.set(v.x, v.z).divideScalar(-v.y);
    this.splashes.step(state.rain, focus, reach, this.ground.uSlant.value, this.rainLight);
    this.ground.uGround.value.set(state.wet, state.puddles, state.snowCover, state.rain);
    if (this.model.idle && [...this.trees].every((tree) => tree.snowLoad < 0.004)) {
      this.sleep();
      return;
    }
    for (const tree of this.trees) this.dress(tree);
  }

  /** Free everything, and clear all trees and ground materials. */
  dispose(): void {
    for (const material of [...this.grounds]) this.removeGround(material);
    for (const tree of this.trees) tree.setWeather(null);
    this.trees.clear();
    this.object.removeFromParent();
    this.snow.dispose();
    this.rain.dispose();
    this.splashes.dispose();
    this.rainFar.dispose();
    this.snowFar.dispose();
    this.dropBlanket();
    this.dropMirror();
    this.ground.uRelief.value.dispose();
  }

  private dropBlanket(): void {
    if (!this.blanket) return;
    this.blanket.removeFromParent();
    this.blanket.geometry.dispose();
    this.blanket.material.dispose();
  }

  private dropMirror(): void {
    if (this.ground.uMirror.value) this.setMirrored(false);
    this.mirror?.dispose();
    this.mirror = null;
    this.ground.uMirror.value = null;
  }

  private setMirrored(on: boolean): void {
    for (const material of this.grounds) {
      const defines = { ...material.defines };
      if (on) defines.CF_MIRROR = "";
      else delete defines.CF_MIRROR;
      material.defines = defines;
      material.needsUpdate = true;
    }
  }

  /** The last trace has gone: switch every effect off. */
  private sleep(): void {
    this.asleep = true;
    this.model.reset();
    this.ground.uGround.value.set(0, 0, 0, 0);
    for (const { mesh } of [this.snow, this.rain, this.splashes, this.rainFar, this.snowFar]) mesh.visible = false;
    this.blanket.visible = false;
    for (const tree of this.trees) tree.setWeather(null);
  }

  private dress(tree: WeatherSubject): void {
    tree.setWeather(this.model.state, { pace: this.model.options.pace, sky: this.light.low, light: this.light.ambient });
  }
}

/** Create rain and snow for a scene. Nothing is drawn until you ask for some. */
export function createWeather(options: WeatherSceneOptions = {}): Weather {
  return new Weather(options);
}
