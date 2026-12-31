import { Rng, hashSeed } from "./rng";

/** Lumps of snow, clouds of snow dust, and drips. */
export type DebrisKind = "clump" | "puff" | "drip";

export interface DebrisOptions {
  capacity: number;
  /** Terminal fall speed, m/s. */
  fall: number;
  /** How quickly the wind takes hold, 1/s. */
  drag: number;
  /** Lifetime in seconds. */
  life: number;
  /** Growth of the radius, m/s. */
  spread: number;
}

export const DEBRIS: Record<DebrisKind, Omit<DebrisOptions, "capacity">> = {
  clump: { fall: 11, drag: 0.9, life: 6, spread: -0.004 },
  puff: { fall: 0.55, drag: 3.2, life: 2.6, spread: 0.34 },
  drip: { fall: 8.5, drag: 1.1, life: 5, spread: 0 },
};

/** A pool of short-lived ballistic particles. The live ones are always the first `count`. */
export class Debris {
  readonly options: DebrisOptions;
  readonly position: Float32Array;
  readonly velocity: Float32Array;
  /** Radius in metres. */
  readonly size: Float32Array;
  readonly age: Float32Array;
  readonly seed: Float32Array;
  count = 0;
  /** Where particles hit the ground during the last step: x, z, size, speed. */
  readonly hits: number[] = [];
  private readonly rng: Rng;

  constructor(kind: DebrisKind, capacity: number, seed = 1) {
    this.options = { ...DEBRIS[kind], capacity };
    this.rng = new Rng(hashSeed(seed, 2203 + capacity));
    this.position = new Float32Array(capacity * 3);
    this.velocity = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.age = new Float32Array(capacity);
    this.seed = new Float32Array(capacity);
  }

  get life(): number {
    return this.options.life;
  }

  /** Returns false when the pool is full. */
  add(x: number, y: number, z: number, size: number, vx = 0, vy = 0, vz = 0): boolean {
    if (this.count >= this.options.capacity) return false;
    const i = this.count++;
    this.position.set([x, y, z], i * 3);
    this.velocity.set([vx, vy, vz], i * 3);
    this.size[i] = size;
    this.age[i] = 0;
    this.seed[i] = this.rng.next();
    return true;
  }

  clear(): void {
    this.count = 0;
    this.hits.length = 0;
  }

  step(dt: number, wx: number, wz: number, speed: number): void {
    const { position: P, velocity: V, size, age, seed, hits } = this;
    const { fall, drag, life, spread } = this.options;
    const h = Math.min(Math.max(dt, 0), 0.25);
    hits.length = 0;
    const k = 1 - Math.exp(-drag * h);
    const gravity = Math.exp(-((9.81 / fall) * h));
    for (let i = 0; i < this.count; i++) {
      const p = i * 3;
      age[i] += h;
      const height = 0.4 + 0.5 * Math.min(1, P[p + 1] / 7);
      const eddy = Math.sin(age[i] * 2.3 + seed[i] * 40) * speed * 0.12;
      V[p] += (wx * speed * height - wz * eddy - V[p]) * k;
      V[p + 2] += (wz * speed * height + wx * eddy - V[p + 2]) * k;
      V[p + 1] = -fall + (V[p + 1] + fall) * gravity;
      for (let c = 0; c < 3; c++) P[p + c] += V[p + c] * h;
      size[i] += spread * h * (spread > 0 ? Math.exp(-age[i] * 0.9) : 1);
      const down = P[p + 1] <= 0.01;
      if (down && fall > 1) hits.push(P[p], P[p + 2], size[i], -V[p + 1]);
      if ((down && fall > 1) || age[i] > life || size[i] <= 0.002) this.remove(i--);
      else if (down) P[p + 1] = 0.01;
    }
  }

  private remove(i: number): void {
    const last = --this.count;
    if (i === last) return;
    this.position.copyWithin(i * 3, last * 3, last * 3 + 3);
    this.velocity.copyWithin(i * 3, last * 3, last * 3 + 3);
    this.size[i] = this.size[last];
    this.age[i] = this.age[last];
    this.seed[i] = this.seed[last];
  }
}
