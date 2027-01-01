import type { WindRig } from "./rig";
import { Rng, hashSeed } from "./rng";
import type { SwaySolver } from "./sway";
import type { WeatherState } from "./weather";

/** Weight of a full load of snow or rain water per m² of leaf area, N. */
const SNOW_WEIGHT = 16;
const WATER_WEIGHT = 8;
/** Droop of loaded twigs in radians. */
const SNOW_DROOP = 0.24;
const WATER_DROOP = 0.1;
/** Seconds of heavy snowfall that fill a branch. */
const FILL = 24;

/** Snow that has just slid off a branch. */
export interface SnowSlide {
  /** Joint of the wind rig that lost its snow. */
  joint: number;
  /** Share of a full load that came off, 0..1. */
  amount: number;
  /** Leaf area of the branch, m². A stand-in for how much snow it held. */
  area: number;
}

/**
 * Snow and water carried by the branches of one tree.
 *
 * Each joint of the wind rig has its own load. The load weighs its branch
 * down, so shedding it lets the branch spring back. Snow slides off when wind
 * or a swinging branch shakes it, and the jolt can bring down the snow on the
 * branches further out.
 */
export class BranchCover {
  /** Snow load per joint, 0..1. */
  readonly snow: Float32Array;
  /** Droop per joint, handed to the solver and the shader. */
  readonly droop: Float32Array;
  /** Extra weight per joint in newtons, for `SwaySolver.weight`. */
  readonly weight: Float32Array;
  /** Filled by `step`, for whoever draws the falling snow. */
  readonly slides: SnowSlide[] = [];
  /** Mean snow load over the crown. */
  mean = 0;

  private readonly rig: WindRig;
  private readonly rng: Rng;
  /** Leaf area directly on each joint, without its children. */
  private readonly area: Float32Array;
  private readonly total: number;
  /** Fixed character of each joint: how exposed it is and how well snow holds. */
  private readonly exposure: Float32Array;
  private readonly hold: Float32Array;
  private readonly droopSpeed: Float32Array;
  /** Joints that shed snow in this step and in the last one. */
  private readonly jolt: Float32Array;
  private readonly joltBefore: Float32Array;

  constructor(rig: WindRig, seed = 1) {
    const n = rig.jointCount;
    this.rig = rig;
    this.rng = new Rng(hashSeed(seed, 6211));
    this.snow = new Float32Array(n);
    this.droop = new Float32Array(n);
    this.droopSpeed = new Float32Array(n);
    this.weight = new Float32Array(n);
    this.jolt = new Float32Array(n);
    this.joltBefore = new Float32Array(n);
    this.exposure = Float32Array.from({ length: n }, () => this.rng.range(0.7, 1.15));
    this.hold = Float32Array.from({ length: n }, () => this.rng.next());
    this.area = Float32Array.from(rig.sail);
    for (let j = 1; j < n; j++) this.area[rig.parent[j]] -= rig.sail[j];
    let total = 0;
    for (let j = 0; j < n; j++) total += this.area[j] = Math.max(0, this.area[j]);
    this.total = total;
  }

  /** Take all snow and water off. */
  clear(): void {
    this.snow.fill(0);
    this.droop.fill(0);
    this.droopSpeed.fill(0);
    this.weight.fill(0);
    this.slides.length = 0;
    this.mean = 0;
  }

  /** Set every branch to the same load at once. */
  fill(load: number): void {
    for (let j = 0; j < this.snow.length; j++) this.snow[j] = Math.min(1, Math.max(0, load * this.exposure[j]));
    this.mean = load;
  }

  /**
   * Gather, melt and shed snow for `dt` seconds.
   * @param foliage share of leaves on the tree; leaves carry rain water
   */
  step(dt: number, weather: WeatherState, sway: SwaySolver, foliage: number, pace = 1): void {
    const { rig, snow, area, rng, hold, droop, droopSpeed, weight, slides } = this;
    const h = Math.min(Math.max(dt, 0), 0.25);
    slides.length = 0;
    if (h <= 0) return;
    const gain = (h * pace * weather.snow) / FILL;
    this.joltBefore.set(this.jolt);
    this.jolt.fill(0);
    const melt = h * pace * weather.melt * 0.8;
    let sum = 0;
    for (let j = 0; j < rig.jointCount; j++) {
      const base = Math.max(0, rig.parent[j]);
      let load = snow[j];
      // The last bit of a load settles slowly, because more of what lands rolls off.
      if (gain > 0) load += gain * this.exposure[j] * (1.25 - load);
      if (load > 0) {
        load -= melt * (0.6 + hold[j] * 0.8);
        const wind = sway.current[j * 8 + 7];
        // A branch that sheds its snow jumps, and shakes the ones it carries.
        const agitation = wind + sway.shake(j) * 5 + Math.max(this.joltBefore[base], this.jolt[base]) * 9;
        // Deep snow lets go more easily than a thin crust.
        const excess = agitation - (8.5 + hold[j] * 7 - load * 3.5);
        const slip = excess > 0 ? excess * 0.2 * h : load > 0.9 ? h * 0.004 : weather.melt > 0.05 ? h * 0.03 * load : 0;
        if (load > 0.12 && rng.chance(slip)) {
          const amount = load * rng.range(0.55, 0.95);
          load -= amount;
          this.jolt[j] = amount;
          slides.push({ joint: j, amount, area: area[j] });
        } else if (wind > 6) load -= h * (wind - 6) * 0.004;
      }
      snow[j] = load = Math.min(1, Math.max(0, load));
      sum += load * area[j];
    }
    this.mean = this.total > 0 ? sum / this.total : 0;

    const water = weather.wet * weather.rain * foliage;
    for (let j = 1; j < rig.jointCount; j++) {
      weight[j] = area[j] * (snow[j] * SNOW_WEIGHT + water * WATER_WEIGHT);
      const goal = snow[j] * SNOW_DROOP + water * WATER_DROOP;
      const w = 7 + hold[j] * 4;
      droopSpeed[j] = (droopSpeed[j] + h * w * w * (goal - droop[j])) / (1 + h * w * 0.36 + h * h * w * w);
      droop[j] += droopSpeed[j] * h;
    }
    for (let j = rig.jointCount - 1; j > 0; j--) if (rig.parent[j] > 0) weight[rig.parent[j]] += weight[j];
  }
}
