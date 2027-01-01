import { place, type Place } from "./contact";
import type { WindClip } from "./types";
import { gustEnvelope, windSpeedAt } from "./windclip";

/** Settings of a `Wind`. Everything can be changed later with `set`. */
export interface WindOptions {
  /** Direction the wind blows toward, in world space. Y is ignored. */
  direction?: Place;
  /** Mean speed in m/s where the wind comes in. Ignored while a curve is playing. */
  strength?: number;
  /** How much the speed swells and drops by itself, 0 for a steady wind, 1 for a very unsteady one. Defaults to 0.3. */
  gustiness?: number;
  /** Gust curve to play instead of `strength`. It starts at time 0 of this wind. */
  curve?: WindClip | null;
  /** Switches the wind off and on without losing the other settings. */
  enabled?: boolean;
  /** Where gusts come in. They reach places downwind of it later, and everything upwind at the same time. Defaults to the origin. */
  origin?: Place;
  /** Speed at which gusts cross the scene in m/s. Defaults to 14. */
  gustSpeed?: number;
  /** Height of the ground at a point. Wind is slower close to it. Defaults to 0 everywhere. */
  height?: ((x: number, z: number) => number) | null;
}

/** Shape of a gust for `Wind.gust`. */
export interface GustOptions {
  /** Wind speed at its strongest moment in m/s. Defaults to 16. */
  peak?: number;
  /** Seconds from start to end. Defaults to 2.5. */
  length?: number;
  /** Seconds until it starts. Defaults to 0. */
  delay?: number;
}

/** Wind at one place and time. */
export interface WindSample {
  /** Velocity along x in m/s. */
  x: number;
  /** Always 0. */
  y: number;
  /** Velocity along z in m/s. */
  z: number;
}

/** Samples per second, and how many are kept: about 34 seconds. */
export const AIR_RATE = 60;
export const AIR_HISTORY = 2048;
/** How far ahead the wind can be told, in samples. */
const AHEAD = AIR_RATE * 20;

/** Eddies that drift with the wind: waves along x, y, z, then phase and strength. Shared with the shader. */
export const EDDIES = [
  [0.47, 0.2, 0.38, 0, 0.55],
  [-0.62, 0.47, 1.26, 1.3, 0.35],
  [2.3, -1.1, -1.95, 4.1, 0.3],
] as const;
/** Share of the speed that eddies add or take, wind speed at the ground, and height at which it is at its full speed. */
export const AIR = { eddy: 0.42, ground: 0.55, full: 9 } as const;

/** One moment of the wind where it comes in. */
interface Moment {
  speed: number;
  driftX: number;
  driftZ: number;
  x: number;
  z: number;
}

const STRIDE = 5;

/**
 * One wind for a whole scene. Give it to trees and forests with `setWind(wind)` and call `update`
 * once per frame before theirs. Then `sample` tells what blows at any place and time: the same
 * gusts and eddies that bend the branches there, for particles, grass, flags and physics.
 */
export class Wind {
  /** Seconds since the start, moved on by `update`. */
  time = 0;
  /** Unit vector of the direction the wind blows toward. */
  readonly direction = { x: 1, y: 0, z: 0 };
  /** Speed of gusts across the scene in m/s. */
  gustSpeed = 14;
  /** @internal Place where gusts come in. */
  readonly origin = { x: 0, y: 0, z: 0 };
  /** @internal Per moment: speed, drift x and z, direction x and z. */
  readonly history = new Float32Array(AIR_HISTORY * STRIDE);
  /** @internal Index of the newest moment, and its time. It is never earlier than `time`. */
  head = 0;
  /** @internal */
  headTime = 0;

  private strength = 3.2;
  private gustiness = 0.3;
  private curve: WindClip | null = null;
  private enabled = true;
  private ground: ((x: number, z: number) => number) | null = null;
  private gusts: { id: string; time: number; peak: number; length: number }[] = [];
  private readonly ahead = new Float32Array(AHEAD * STRIDE);
  private known = 0;
  private readonly now: Moment = { speed: 0, driftX: 0, driftZ: 0, x: 1, z: 0 };
  private readonly then: Moment = { speed: 0, driftX: 0, driftZ: 0, x: 1, z: 0 };

  constructor(options: WindOptions = {}) {
    this.set({ direction: [1, 0, 0.22], ...options });
    // As if it had been blowing like this for a while.
    const { x, z } = this.direction;
    const speed = this.speedFor(0);
    for (let i = 0; i < AIR_HISTORY; i++) {
      const back = ((i === 0 ? 0 : AIR_HISTORY - i) / AIR_RATE) * drift(speed);
      this.history.set([speed, -back * x, -back * z, x, z], i * STRIDE);
    }
    this.settle();
  }

  /** Change settings. What is left out stays as it is. Gusts already on their way keep going. */
  set(options: WindOptions): void {
    if (options.direction) {
      const [x, , z] = place(options.direction);
      const l = Math.hypot(x, z);
      [this.direction.x, this.direction.z] = l > 1e-6 ? [x / l, z / l] : [1, 0];
    }
    if (options.strength !== undefined) this.strength = Math.max(0, options.strength);
    if (options.gustiness !== undefined) this.gustiness = Math.max(0, options.gustiness);
    if (options.curve !== undefined) this.curve = options.curve;
    if (options.enabled !== undefined) this.enabled = options.enabled;
    if (options.gustSpeed !== undefined) this.gustSpeed = Math.max(1, options.gustSpeed);
    if (options.height !== undefined) this.ground = options.height;
    if (options.origin) [this.origin.x, this.origin.y, this.origin.z] = place(options.origin);
    this.known = 0;
  }

  /** Send a gust through the scene, on top of whatever blows. */
  gust({ peak = 16, length = 2.5, delay = 0 }: GustOptions = {}): void {
    this.gusts.push({ id: "", time: this.time + Math.max(0, delay) + length / 2, peak, length });
    this.known = 0;
  }

  /** Advance the wind. Call it once per frame, before the trees. */
  update(dt: number): void {
    this.time += Math.max(0, dt);
    this.known = 0;
    while (this.headTime < this.time - 1e-9) {
      const from = this.head * STRIDE;
      this.head = (this.head + 1) % AIR_HISTORY;
      this.headTime += 1 / AIR_RATE;
      this.write(this.history, this.head * STRIDE, this.history, from, this.headTime);
    }
    this.gusts = this.gusts.filter((gust) => gust.time + gust.length > this.time);
    this.settle();
  }

  /** Wind speed right now where the wind comes in, in m/s. */
  get speed(): number {
    return this.now.speed;
  }

  /** @internal How far the eddies have drifted along x and z. */
  get drift(): [number, number] {
    return [this.now.driftX, this.now.driftZ];
  }

  /**
   * Wind speed at a place in m/s.
   * @param position place in world space
   * @param time seconds on the clock of this wind, by default now; up to 30 seconds ago or 20 ahead
   */
  speedAt(position: Place, time = this.time): number {
    return "x" in position ? this.flowAt(position.x, position.y, position.z, time) : this.flowAt(position[0], position[1], position[2], time);
  }

  /**
   * Wind velocity at a place in m/s. The future is a forecast: it holds as long as nothing is changed.
   * @param position place in world space
   * @param time seconds on the clock of this wind, by default now; up to 30 seconds ago or 20 ahead
   * @param out object that receives x, y and z, such as a `THREE.Vector3`; by default a new one
   */
  sample<T extends WindSample = WindSample>(position: Place, time = this.time, out: T = { x: 0, y: 0, z: 0 } as T): T {
    const speed = this.speedAt(position, time);
    const { x, z } = time === this.time ? this.now : this.read(time, this.then);
    out.x = x * speed;
    out.y = 0;
    out.z = z * speed;
    return out;
  }

  /** @internal Speed without height and eddies, for things as large as a tree. */
  gustAt(x: number, z: number, time = this.time): number {
    const along = (x - this.origin.x) * this.direction.x + (z - this.origin.z) * this.direction.z;
    return along <= 0 && time === this.time ? this.now.speed : this.read(time - Math.max(0, along) / this.gustSpeed, this.then).speed;
  }

  /** @internal Same as `speedAt`, with plain numbers. */
  flowAt(x: number, y: number, z: number, time = this.time): number {
    const base = this.gustAt(x, z, time);
    const { driftX, driftZ } = time === this.time ? this.now : this.read(time, this.then);
    const dx = x - driftX;
    const dz = z - driftZ;
    let eddy = 0;
    for (const [kx, ky, kz, phase, size] of EDDIES) eddy += Math.sin(dx * kx + y * ky + dz * kz + phase) * size;
    const up = Math.min(1, Math.max(0, y - (this.ground ? this.ground(x, z) : 0)) / AIR.full);
    return Math.max(0, base * (AIR.ground + (1 - AIR.ground) * up) * (1 + eddy * AIR.eddy));
  }

  /** Speed where the wind comes in, as the settings have it. */
  private speedFor(t: number): number {
    if (!this.enabled) return 0;
    let speed = this.curve ? windSpeedAt(this.curve, t) : this.strength * Math.max(0, 1 + this.gustiness * swell(t));
    const calm = speed;
    for (const gust of this.gusts) speed += Math.max(0, gust.peak - calm) * gustEnvelope(gust, t);
    return speed;
  }

  private write(to: Float32Array, at: number, from: Float32Array, last: number, t: number): void {
    const { x, z } = this.direction;
    const speed = this.speedFor(t);
    const step = drift(speed) / AIR_RATE;
    to[at] = speed;
    to[at + 1] = from[last + 1] + x * step;
    to[at + 2] = from[last + 2] + z * step;
    to[at + 3] = x;
    to[at + 4] = z;
  }

  private settle(): void {
    this.read(this.time, this.now);
  }

  /** The wind where it comes in at any time. */
  private read(time: number, out: Moment): Moment {
    const back = (this.headTime - time) * AIR_RATE;
    if (back >= 0) {
      const b = Math.min(AIR_HISTORY - 2, back);
      const k = Math.floor(b);
      const i = ((this.head - k + AIR_HISTORY) % AIR_HISTORY) * STRIDE;
      const j = ((this.head - k - 1 + AIR_HISTORY) % AIR_HISTORY) * STRIDE;
      return blend(this.history, i, this.history, j, b - k, out);
    }
    const f = Math.min(AHEAD - 1, -back);
    const k = Math.floor(f);
    for (; this.known <= Math.min(AHEAD - 1, k + 1); this.known++) {
      const first = this.known === 0;
      this.write(this.ahead, this.known * STRIDE, first ? this.history : this.ahead, (first ? this.head : this.known - 1) * STRIDE, this.headTime + (this.known + 1) / AIR_RATE);
    }
    // `ahead` starts one step after the newest moment.
    if (k === 0) return blend(this.history, this.head * STRIDE, this.ahead, 0, f, out);
    return blend(this.ahead, (k - 1) * STRIDE, this.ahead, k * STRIDE, f - k, out);
  }
}

/** One wind for trees, forests and everything else in a scene. */
export function createWind(options: WindOptions = {}): Wind {
  return new Wind(options);
}

/** Eddies drift a little slower than the air, and never quite stop. */
const drift = (speed: number): number => speed * 0.8 + 0.6;
const swell = (t: number): number => Math.sin(t * 0.61) * 0.5 + Math.sin(t * 1.37 + 1.3) * 0.3 + Math.sin(t * 2.9 + 0.4) * 0.2;

function blend(a: Float32Array, i: number, b: Float32Array, j: number, t: number, out: Moment): Moment {
  out.speed = a[i] + (b[j] - a[i]) * t;
  out.driftX = a[i + 1] + (b[j + 1] - a[i + 1]) * t;
  out.driftZ = a[i + 2] + (b[j + 2] - a[i + 2]) * t;
  out.x = a[i + 3] + (b[j + 3] - a[i + 3]) * t;
  out.z = a[i + 4] + (b[j + 4] - a[i + 4]) * t;
  return out;
}
