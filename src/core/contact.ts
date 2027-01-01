/** A place in metres: a `THREE.Vector3`, or anything else with x, y and z, or three numbers. */
export type Place = { readonly x: number; readonly y: number; readonly z: number } | readonly [x: number, y: number, z: number];

/** A ball that pushes branches and leaves aside. A `THREE.Sphere` fits. */
export interface SphereCollider {
  /** Middle in world space. Read on every update, so a `mesh.position` can stay in here and move. */
  center: Place;
  /** Radius in metres. */
  radius: number;
  /** Strongest push against wood in newtons. Thick limbs hold against it, thin ones give way. Defaults to 250. */
  force?: number;
}

/** An upright or tilted capsule, such as a character. A `Capsule` of `three/addons/math/Capsule.js` fits. */
export interface CapsuleCollider {
  /** Middle of the ball at one end, in world space. Read on every update. */
  start: Place;
  /** Middle of the ball at the other end. */
  end: Place;
  /** Radius in metres. */
  radius: number;
  /** Strongest push against wood in newtons. Thick limbs hold against it, thin ones give way. Defaults to 250. */
  force?: number;
}

/** Something that branches and leaves give way to. */
export type Collider = SphereCollider | CapsuleCollider;

export const DEFAULT_FORCE = 250;

/** Leaves are parted out to the surface of this many bodies at once. Branches give way to all of them. */
export const MAX_PARTED = 8;

/** Shared by `partLeaves` and the vertex shaders. */
export const PART = {
  /** Leaves start to draw aside at this many radii. */
  reach: 1.35,
  /** Farthest that a leaf is moved, in metres. */
  most: 0.6,
  /** Share of a twig, from its foot, over which leaves gain the freedom to move. */
  root: 1 / 3,
} as const;

/** A collider in the space of a plant, now and one frame ago. */
export interface Body {
  /** Both ends of the axis, xyz xyz. */
  now: Float64Array;
  before: Float64Array;
  radius: number;
  force: number;
}

export const place = (p: Place): [number, number, number] => ("x" in p ? [p.x, p.y, p.z] : [p[0], p[1], p[2]]);

/** Vector from the axis of a body to a point, and its length. `t` runs from 0, one frame ago, to 1, now. */
export function fromAxis(body: Body, t: number, x: number, y: number, z: number, out: Float64Array): number {
  const { now, before } = body;
  const ax = before[0] + (now[0] - before[0]) * t;
  const ay = before[1] + (now[1] - before[1]) * t;
  const az = before[2] + (now[2] - before[2]) * t;
  const bx = before[3] + (now[3] - before[3]) * t - ax;
  const by = before[4] + (now[4] - before[4]) * t - ay;
  const bz = before[5] + (now[5] - before[5]) * t - az;
  const along = bx * bx + by * by + bz * bz;
  const k = along > 1e-9 ? Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / along)) : 0;
  out[0] = x - ax - bx * k;
  out[1] = y - ay - by * k;
  out[2] = z - az - bz * k;
  return Math.hypot(out[0], out[1], out[2]);
}

const away = new Float64Array(3);

/** Move a point out of the bodies, by the share `weight`. Changes `p`. The vertex shaders do the same. */
export function partLeaves(bodies: readonly Body[], p: [number, number, number], weight = 1): void {
  for (let i = 0; i < Math.min(MAX_PARTED, bodies.length); i++) {
    const r = bodies[i].radius;
    const l = fromAxis(bodies[i], 1, p[0], p[1], p[2], away);
    const reach = r * PART.reach;
    if (l >= reach) continue;
    const move = (Math.min(PART.most, r - (l * r) / reach) * weight) / Math.max(l, 1e-4);
    for (let c = 0; c < 3; c++) p[c] += away[c] * move;
  }
}

/** Cells of the grid along x, y and z. Powers of two, and together one texture of 128 by 128. */
const GRID = [32, 16, 32] as const;
export const TOUCH_GRID = { size: GRID, cell: 0.35, texture: 128 } as const;
const CELLS = GRID[0] * GRID[1] * GRID[2];
const SUBSTEP = 1 / 60;

/**
 * Memory of a forest for what has touched it. Space is divided into cells, and each cell
 * that something has passed through is a small spring: it gives way, and swings back once it
 * is free. The grid repeats in all directions, and a cell remembers which place it stands for,
 * so a few thousand cells serve a world of any size.
 */
export class TouchField {
  /** Per cell: how far leaves are moved, xyz, and the place it stands for. 0 is an empty cell. */
  readonly data = new Float32Array(CELLS * 4);
  /** Corners of a box around everything that is moving. */
  readonly low: [number, number, number] = [0, 0, 0];
  readonly high: [number, number, number] = [0, 0, 0];
  private readonly speed = new Float32Array(CELLS * 3);
  private readonly cells = new Int16Array(CELLS * 3);
  private readonly held = new Uint8Array(CELLS);
  private readonly active: number[] = [];

  /** Nothing is out of place. */
  get still(): boolean {
    return this.active.length === 0;
  }

  /** Let bodies push, and let everything else swing back. */
  step(dt: number, bodies: readonly Body[]): void {
    if (this.still && bodies.length === 0) return;
    const span = Math.min(dt, 0.25);
    const steps = Math.ceil(span / SUBSTEP - 1e-3);
    for (let i = 0; i < steps; i++) this.substep(span / steps, (i + 1) / steps, bodies);
    this.measure();
  }

  private substep(h: number, t: number, bodies: readonly Body[]): void {
    const { data, speed, held, active } = this;
    const { cell } = TOUCH_GRID;
    const follow = 1 - Math.exp(-h * 32);
    for (const body of bodies) {
      const { now, before, radius } = body;
      const reach = radius * PART.reach + cell * 0.4;
      const range = [0, 1, 2].map((c) => {
        const a = before[c] + (now[c] - before[c]) * t;
        const b = before[c + 3] + (now[c + 3] - before[c + 3]) * t;
        return [Math.floor((Math.min(a, b) - reach) / cell), Math.floor((Math.max(a, b) + reach) / cell)];
      });
      for (let y = range[1][0]; y <= range[1][1]; y++) {
        for (let z = range[2][0]; z <= range[2][1]; z++) {
          for (let x = range[0][0]; x <= range[0][1]; x++) {
            const l = fromAxis(body, t, (x + 0.5) * cell, (y + 0.5) * cell, (z + 0.5) * cell, away);
            const wanted = Math.min(PART.most, radius * (1 - l / reach));
            if (wanted <= 0) continue;
            const i = this.claim(x, y, z);
            if (i < 0) continue;
            held[i] = 1;
            const inv = 1 / Math.max(l, 1e-4);
            const short = wanted - (data[i * 4] * away[0] + data[i * 4 + 1] * away[1] + data[i * 4 + 2] * away[2]) * inv;
            for (let c = 0; c < 3; c++) {
              // Leaves are taken along a little by what brushes past them.
              const drag = ((now[c] - before[c]) * (t > 0 ? 1 : 0) * wanted) / Math.max(radius, 0.1);
              const move = Math.max(0, short) * away[c] * inv * follow + drag * follow * 0.25;
              data[i * 4 + c] += move;
              speed[i * 3 + c] += (move / h - speed[i * 3 + c]) * 0.5;
            }
          }
        }
      }
    }
    for (let k = active.length - 1; k >= 0; k--) {
      const i = active[k];
      if (held[i]) {
        held[i] = 0;
        continue;
      }
      // Neighbours swing at slightly different rates, or a whole bush would move like jelly.
      const w = Math.PI * 2 * (1.25 + 0.75 * (((i * 0.618034) % 1) + 1) * 0.5);
      const inv = 1 / (1 + 2 * 0.15 * w * h + h * h * w * w);
      let most = 0;
      for (let c = 0; c < 3; c++) {
        speed[i * 3 + c] = (speed[i * 3 + c] - h * w * w * data[i * 4 + c]) * inv;
        data[i * 4 + c] += speed[i * 3 + c] * h;
        most = Math.max(most, Math.abs(data[i * 4 + c]), Math.abs(speed[i * 3 + c]) * 0.1);
      }
      if (most > 0.002) continue;
      data.fill(0, i * 4, i * 4 + 4);
      speed.fill(0, i * 3, i * 3 + 3);
      active[k] = active[active.length - 1];
      active.pop();
    }
  }

  /** Shove everything around a place. The impulse is in newton seconds. */
  push(x: number, y: number, z: number, jx: number, jy: number, jz: number, radius: number): void {
    const { cell } = TOUCH_GRID;
    const strength = Math.hypot(jx, jy, jz);
    if (!(strength > 0)) return;
    // The stronger the blow, the closer it gets to the farthest that leaves can swing.
    const gain = (PART.most * 9 * strength) / (strength + 18) / strength;
    const at = [x, y, z].map((v) => [Math.floor((v - radius) / cell), Math.floor((v + radius) / cell)]);
    for (let j = at[1][0]; j <= at[1][1]; j++) {
      for (let k = at[2][0]; k <= at[2][1]; k++) {
        for (let i = at[0][0]; i <= at[0][1]; i++) {
          const d = Math.hypot((i + 0.5) * cell - x, (j + 0.5) * cell - y, (k + 0.5) * cell - z) / radius;
          if (d >= 1) continue;
          const to = this.claim(i, j, k);
          if (to < 0) continue;
          const share = (1 - d * d) * gain;
          [jx, jy, jz].forEach((v, c) => (this.speed[to * 3 + c] += v * share));
        }
      }
    }
    this.measure();
  }

  /** How far a fully flexible leaf at a place is moved. The vertex shaders do the same. */
  at(x: number, y: number, z: number): [number, number, number] {
    const { cell } = TOUCH_GRID;
    const p = [x / cell - 0.5, y / cell - 0.5, z / cell - 0.5];
    const low = p.map(Math.floor);
    const out: [number, number, number] = [0, 0, 0];
    for (let k = 0; k < 8; k++) {
      const corner = [k & 1, (k >> 1) & 1, k >> 2];
      const [i, j, l] = corner.map((v, c) => low[c] + v);
      const weight = corner.reduce((w, v, c) => w * (v ? p[c] - low[c] : 1 - (p[c] - low[c])), 1);
      const from = slot(i, j, l) * 4;
      if (this.data[from + 3] !== owner(i, j, l)) continue;
      for (let c = 0; c < 3; c++) out[c] += this.data[from + c] * weight;
    }
    return out;
  }

  /** Cell for a place, or -1 while another place far away still needs it. */
  private claim(x: number, y: number, z: number): number {
    const i = slot(x, y, z);
    const id = owner(x, y, z);
    const has = this.data[i * 4 + 3];
    if (has === id) return i;
    if (has !== 0) {
      if (this.held[i] || Math.hypot(this.data[i * 4], this.data[i * 4 + 1], this.data[i * 4 + 2]) > 0.03) return -1;
      this.data.fill(0, i * 4, i * 4 + 3);
      this.speed.fill(0, i * 3, i * 3 + 3);
    } else this.active.push(i);
    this.data[i * 4 + 3] = id;
    this.cells.set([x, y, z], i * 3);
    return i;
  }

  private measure(): void {
    const { low, high, cells } = this;
    low.fill(Infinity);
    high.fill(-Infinity);
    for (const i of this.active) {
      for (let c = 0; c < 3; c++) {
        low[c] = Math.min(low[c], (cells[i * 3 + c] - 0.5) * TOUCH_GRID.cell);
        high[c] = Math.max(high[c], (cells[i * 3 + c] + 1.5) * TOUCH_GRID.cell);
      }
    }
    if (this.still) {
      low.fill(0);
      high.fill(0);
    }
  }
}

const slot = (x: number, y: number, z: number): number => (x & 31) + (z & 31) * 32 + (y & 15) * 1024;
/** Number of the repeat of the grid that a cell lies in, never 0. Exact as a 32-bit float. */
const owner = (x: number, y: number, z: number): number => ((x >> 5) & 127) + ((z >> 5) & 127) * 128 + ((y >> 4) & 15) * 16384 + 1;
