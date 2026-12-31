import * as THREE from "three";
import { EFFECT_BUDGET } from "../core/quality";
import type { Quality } from "../core/types";
import { WeatherModel, type WeatherOptions, type WeatherState } from "../core/weather";
import { Precipitation, precipitationUniforms, setShelters, Splashes, type Shelter } from "./precipitation";
import type { Tree } from "./Tree";
import { dressGround, type GroundUniforms } from "./weatherGround";

export interface WeatherSceneOptions extends Partial<WeatherOptions> {
  /** Sets how many flakes and drops are drawn. */
  quality?: Quality;
  /** Set when the scene is drawn into a target with a velocity attachment. */
  velocity?: boolean;
}

/** Colours the weather borrows from the scene around it, in linear light. */
export interface WeatherLight {
  /** Sky just above the horizon, and overhead. */
  low: THREE.Color;
  high: THREE.Color;
  /** Light that falls on flakes, drops and clumps. */
  ambient: THREE.Color;
}

/**
 * Rain and snow for a scene with trees. Add `object` to the scene, `add` the
 * trees, and call `update` once per frame before updating the trees.
 */
export class Weather {
  readonly object = new THREE.Group();
  readonly light: WeatherLight = { low: new THREE.Color(0.55, 0.6, 0.66), high: new THREE.Color(0.38, 0.43, 0.5), ambient: new THREE.Color(0.8, 0.84, 0.9) };
  private readonly model = new WeatherModel();
  private readonly trees = new Set<Tree>();
  private readonly shared = precipitationUniforms();
  private readonly ground: GroundUniforms;
  private readonly velocity: boolean;
  private snow!: Precipitation;
  private rain!: Precipitation;
  private splashes!: Splashes;
  private readonly wind = new THREE.Vector3();
  private readonly windMean = new THREE.Vector3();
  private asleep = true;

  constructor({ quality = "medium", velocity = false, ...options }: WeatherSceneOptions = {}) {
    this.velocity = velocity;
    this.object.name = "CanopyForgeWeather";
    this.ground = {
      ...this.shared,
      uGround: { value: new THREE.Vector4() },
      uSlant: { value: new THREE.Vector2() },
      uSkyLow: { value: this.light.low },
      uSkyHigh: { value: this.light.high },
      uCrown: { value: new THREE.Color(0.035, 0.045, 0.03) },
    };
    this.setQuality(quality);
    this.set(options);
  }

  /** Change how many flakes and drops are drawn. */
  setQuality(quality: Quality): void {
    for (const part of [this.snow, this.rain, this.splashes]) part?.dispose();
    const budget = EFFECT_BUDGET[quality];
    this.snow = new Precipitation("snow", budget.flakes, this.shared, this.velocity);
    this.rain = new Precipitation("rain", budget.drops, this.shared, this.velocity);
    this.splashes = new Splashes(budget.splashes, this.shared, this.velocity);
    this.object.add(this.snow.mesh, this.rain.mesh, this.splashes.mesh);
  }

  /** Change what falls. Everything follows gradually. */
  set(options: Partial<WeatherOptions>): void {
    this.model.set(options);
    if (!this.model.idle) this.asleep = false;
  }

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

  /** Let the weather act on a tree. */
  add(tree: Tree): void {
    this.trees.add(tree);
    if (!this.asleep) this.dress(tree);
  }

  remove(tree: Tree): void {
    if (this.trees.delete(tree)) tree.setWeather(null);
  }

  /** Let a ground material get wet, hold puddles and gather snow. */
  addGround(material: THREE.Material): void {
    dressGround(material, this.ground);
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
    for (const tree of this.trees) shelters.push(tree.crown());
    let reach = 12;
    if (shelters.length > 0) {
      for (const s of shelters) focus.add(s.centre);
      focus.divideScalar(shelters.length);
      for (const s of shelters) reach = Math.max(reach, s.centre.distanceTo(focus) + s.radius * 1.7);
    }
    setShelters(this.shared, shelters);
    this.snow.step(h, state.snow, this.windMean, focus, camera, this.light.ambient);
    this.rain.step(h, state.rain, this.windMean, focus, camera, this.light.ambient);
    const v = this.rain.velocity;
    this.ground.uSlant.value.set(v.x, v.z).divideScalar(-v.y);
    this.splashes.step(state.rain, focus, reach, this.ground.uSlant.value, this.light.ambient);
    this.ground.uGround.value.set(state.wet, state.puddles, state.snowCover, state.rain);
    if (this.model.idle && [...this.trees].every((tree) => tree.snowLoad < 0.004)) {
      this.sleep();
      return;
    }
    for (const tree of this.trees) this.dress(tree);
  }

  dispose(): void {
    for (const tree of this.trees) tree.setWeather(null);
    this.trees.clear();
    this.object.removeFromParent();
    this.snow.dispose();
    this.rain.dispose();
    this.splashes.dispose();
  }

  /** The last trace has gone: switch every effect off. */
  private sleep(): void {
    this.asleep = true;
    this.model.reset();
    this.ground.uGround.value.set(0, 0, 0, 0);
    for (const { mesh } of [this.snow, this.rain, this.splashes]) mesh.visible = false;
    for (const tree of this.trees) tree.setWeather(null);
  }

  private dress(tree: Tree): void {
    tree.setWeather(this.model.state, { pace: this.model.options.pace, sky: this.light.low, light: this.light.ambient });
  }
}

export function createWeather(options: WeatherSceneOptions = {}): Weather {
  return new Weather(options);
}
