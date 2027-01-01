import { Rng, hashSeed } from "./rng";

const GRAVITY = 9.81;
const STEP = 1 / 60;
/** Side of a litter cell in metres, and cells per side of the grid. */
const CELL = 0.3;
const CELLS = 160;
/** Thickness that one more leaf adds to its cell, and the deepest pile. */
const LEAF_THICKNESS = 0.0032;
const MAX_PILE = 0.11;
/** Leaves this far out have left the scene. */
const REACH = 48;

export const LEAF_FREE = 0;
export const LEAF_AIR = 1;
export const LEAF_GROUND = 2;

/** Limits of a `LeafFlight`. */
export interface FlightOptions {
  /** Leaves in the air at most. */
  air: number;
  /** Leaves lying on the ground at most. */
  ground: number;
  /** Seed for all random choices. */
  seed: number;
}

/** A leaf to hand over to a `LeafFlight`. */
export interface LooseLeaf {
  /** Position x in metres. */
  x: number;
  /** Position y in metres. */
  y: number;
  /** Position z in metres. */
  z: number;
  /** Blade length in metres. */
  size: number;
  /** 0 flat, 1 curled up. */
  curl: number;
  /** Linear RGB colour. */
  colour: readonly [number, number, number];
}

/**
 * Leaves that have left the tree.
 *
 * Each one is a thin plate: the air resists it face-on far more than edge-on,
 * and the pressure acts ahead of its centre. That is enough to make it swing,
 * glide sideways and tumble on its own. On the ground it comes to rest on the
 * leaves already there until a gust picks it up again.
 */
export class LeafFlight {
  /** Most leaves it can hold, in the air and on the ground. */
  readonly capacity: number;
  /** Per leaf: 0 free slot, 1 in the air, 2 on the ground. */
  readonly state: Uint8Array;
  /** xyz per leaf, tree space. */
  readonly position: Float32Array;
  /** xyz per leaf in m/s. */
  readonly velocity: Float32Array;
  /** Orientation quaternion xyzw. +Y is the midrib, +Z the upper face. */
  readonly turn: Float32Array;
  /** Blade length per leaf in metres. */
  readonly size: Float32Array;
  /** Curl per leaf, 0 flat to 1 curled up. */
  readonly curl: Float32Array;
  /** Linear RGB per leaf. */
  readonly colour: Float32Array;
  /** Leaves whose resting place changed since the list was last emptied. */
  readonly touched = new Set<number>();
  /** Leaves in the air right now. */
  airborne = 0;
  /** Leaves on the ground right now. */
  settled = 0;

  private readonly options: FlightOptions;
  private readonly rng: Rng;
  private readonly spin: Float32Array;
  private readonly age: Float32Array;
  /** Per-leaf aerodynamic character: lift, spin bias, grip on the ground. */
  private readonly nature: Float32Array;
  private readonly rest: Float32Array;
  private readonly landing: Float32Array;
  private readonly piles = new Uint16Array(CELLS * CELLS);
  private readonly free: number[] = [];
  /** Leaves on the ground, in no particular order. */
  private readonly lying: number[] = [];
  private flow = 0;
  private cursor = 0;

  constructor(options: Partial<FlightOptions> = {}) {
    this.options = { air: 2000, ground: 9000, seed: 1, ...options };
    const n = this.options.air + this.options.ground;
    this.capacity = n;
    this.rng = new Rng(hashSeed(this.options.seed, 4177));
    this.state = new Uint8Array(n);
    this.position = new Float32Array(n * 3);
    this.velocity = new Float32Array(n * 3);
    this.turn = new Float32Array(n * 4);
    this.size = new Float32Array(n);
    this.curl = new Float32Array(n);
    this.colour = new Float32Array(n * 3);
    this.spin = new Float32Array(n * 3);
    this.age = new Float32Array(n);
    this.nature = new Float32Array(n * 3);
    this.rest = new Float32Array(n * 4);
    this.landing = new Float32Array(n);
    for (let i = n - 1; i >= 0; i--) this.free.push(i);
  }

  /** Room for more leaves in the air. */
  get room(): number {
    return Math.max(0, this.options.air - this.airborne);
  }

  /** Remove every leaf. */
  clear(): void {
    this.state.fill(LEAF_FREE);
    this.free.length = 0;
    for (let i = this.capacity - 1; i >= 0; i--) this.free.push(i);
    this.lying.length = 0;
    this.piles.fill(0);
    this.airborne = 0;
    this.settled = 0;
    for (let i = 0; i < this.capacity; i++) this.touched.add(i);
  }

  /** Let a leaf go. Returns its index, or -1 when the air is full. */
  release(leaf: LooseLeaf, vx = 0, vy = 0, vz = 0): number {
    if (this.room === 0) return -1;
    const i = this.take(leaf);
    if (i < 0) return -1;
    const { rng } = this;
    this.velocity.set([vx + rng.signed() * 0.2, vy, vz + rng.signed() * 0.2], i * 3);
    randomTurn(rng, this.turn, i * 4);
    this.spin.set([rng.signed() * 3, rng.signed() * 3, rng.signed() * 3], i * 3);
    this.state[i] = LEAF_AIR;
    this.airborne++;
    return i;
  }

  /** Put a leaf straight onto the ground, for leaves that fell unseen. */
  lay(leaf: LooseLeaf): number {
    const i = this.take(leaf);
    if (i < 0) return -1;
    this.airborne++;
    this.pickRest(i, this.rng.range(0, Math.PI * 2));
    this.turn.set(this.rest.subarray(i * 4, i * 4 + 4), i * 4);
    this.settle(i);
    return i;
  }

  /** Remove roughly `count` leaves from the ground, for rotting away. */
  decay(count: number): void {
    for (let n = Math.min(count, this.settled); n > 0; n--) this.remove(this.rng.int(this.lying.length));
  }

  /**
   * Move the leaves in the air, and let gusts pick up some from the ground.
   * @param dt seconds since the last call
   * @param x wind direction, horizontal unit vector
   * @param speed wind speed in m/s at crown height
   * @param hold 0..1, how firmly wet or snow-covered leaves stick to the ground
   */
  step(dt: number, x: number, z: number, speed: number, hold = 0): void {
    const span = Math.min(Math.max(dt, 0), 0.25);
    if (span <= 0) return;
    const steps = Math.max(1, Math.ceil(span / STEP - 1e-3));
    for (let s = 0; s < steps; s++) {
      this.flow += (speed * 0.7 + 0.4) * (span / steps);
      if (this.airborne > 0) this.fly(span / steps, x, z, speed);
    }
    this.stir(span, x, z, speed * (1 - Math.min(1, hold)));
  }

  private take(leaf: LooseLeaf): number {
    if (this.free.length === 0 && this.lying.length > 0) this.remove(this.rng.int(this.lying.length));
    const i = this.free.pop();
    if (i === undefined) return -1;
    const { rng } = this;
    this.position.set([leaf.x, leaf.y, leaf.z], i * 3);
    this.size[i] = leaf.size;
    this.curl[i] = leaf.curl;
    this.colour.set(leaf.colour, i * 3);
    this.age[i] = 0;
    this.landing[i] = 0;
    // Most leaves swing and tumble; a few spin like propellers.
    this.nature.set([rng.range(0.5, 1.5), rng.chance(0.3) ? rng.signed() * 9 : rng.signed() * 1.5, rng.next()], i * 3);
    return i;
  }

  private fly(h: number, wx: number, wz: number, speed: number): void {
    const { position: P, velocity: V, turn: Q, spin: W, nature: N, state, flow } = this;
    let left = this.airborne;
    for (let i = 0; i < this.capacity && left > 0; i++) {
      if (state[i] !== LEAF_AIR) continue;
      left--;
      const p = i * 3;
      const q = i * 4;
      this.age[i] += h;
      const x = P[p];
      const y = P[p + 1];
      const z = P[p + 2];
      if (x * x + z * z > REACH * REACH || this.age[i] > 45) {
        this.discard(i);
        continue;
      }
      if (this.landing[i] > 0) {
        this.land(i, h);
        continue;
      }

      // Air moves slower near the ground and carries eddies along with it.
      const along = x * wx + z * wz - flow;
      const across = z * wx - x * wz;
      const e1 = Math.sin(along * 0.55 + across * 0.4 + y * 0.3) + 0.6 * Math.sin(along * 1.7 - across * 1.1 + y * 0.9 + 2.1);
      const e2 = Math.sin(along * 0.8 - across * 0.6 + 1.3) + 0.7 * Math.sin(along * 2.1 + across * 1.4 - y * 0.8 + 0.7);
      const e3 = Math.sin(along * 0.67 + across * 0.9 - y * 0.5 + 4.2);
      const u = speed * (0.16 + 0.44 * Math.min(1, y / 7)) * (1 + e1 * 0.24);
      const side = (0.12 + speed * 0.13) * e3;
      const lift = (0.06 + speed * 0.105) * e2 * Math.min(1, 0.35 + y * 0.4);
      const rx = wx * u - wz * side - V[p];
      const ry = lift - V[p + 1];
      const rz = wz * u + wx * side - V[p + 2];

      const qx = Q[q];
      const qy = Q[q + 1];
      const qz = Q[q + 2];
      const qw = Q[q + 3];
      const nx = 2 * (qx * qz + qw * qy);
      const ny = 2 * (qy * qz - qw * qx);
      const nz = 1 - 2 * (qx * qx + qy * qy);
      const face = rx * nx + ry * ny + rz * nz;
      const tx = rx - nx * face;
      const ty = ry - ny * face;
      const tz = rz - nz * face;
      const slide = Math.hypot(tx, ty, tz);
      const press = Math.abs(face);

      // Face-on terminal speed about 0.9 m/s, edge-on about 3 m/s; both solved implicitly.
      const kn = (12 * press) / (1 + 12 * press * h);
      const kt = (0.95 * slide + 0.3) / (1 + (0.95 * slide + 0.3) * h);
      V[p] += (nx * face * kn + tx * kt) * h;
      V[p + 1] += (ny * face * kn + ty * kt - GRAVITY) * h;
      V[p + 2] += (nz * face * kn + tz * kt) * h;

      // Pressure sits ahead of the centre and pitches the leaf; air drags on its spin.
      const pitch = slide > 1e-4 ? (N[p] * 34 * face * Math.min(slide, 3.5)) / (slide * (1 + press * 0.6)) : 0;
      const damp = 1 / (1 + h * (2.1 + (press + slide) * 0.55));
      const bias = N[p + 1] * 2.1;
      W[p] = (W[p] + h * ((ny * tz - nz * ty) * pitch + nx * bias)) * damp;
      W[p + 1] = (W[p + 1] + h * ((nz * tx - nx * tz) * pitch + ny * bias)) * damp;
      W[p + 2] = (W[p + 2] + h * ((nx * ty - ny * tx) * pitch + nz * bias)) * damp;
      const rate = Math.hypot(W[p], W[p + 1], W[p + 2]);
      if (rate > 22) for (let c = 0; c < 3; c++) W[p + c] *= 22 / rate;
      rotate(Q, q, W[p] * h, W[p + 1] * h, W[p + 2] * h);

      P[p] = x + V[p] * h;
      P[p + 1] = y + V[p + 1] * h;
      P[p + 2] = z + V[p + 2] * h;
      const floor = this.floor(P[p], P[p + 2]) + 0.012 + this.size[i] * 0.2 * (1 - Math.abs(ny));
      if (P[p + 1] < floor) {
        P[p + 1] = floor;
        const run = Math.hypot(V[p], V[p + 2]);
        if (run > 1.6 + N[p + 2] * 2.5 && speed > 6) {
          // Too fast to stop: skip along the ground.
          V[p + 1] = Math.abs(V[p + 1]) * 0.3 + run * 0.16;
          V[p] *= 0.72;
          V[p + 2] *= 0.72;
          W[p] += wz * run * 2.5;
          W[p + 2] -= wx * run * 2.5;
        } else {
          this.pickRest(i, Math.atan2(2 * (qx * qy - qw * qz), 1 - 2 * (qx * qx + qz * qz)), ny < 0);
          this.landing[i] = 0.3;
        }
      }
    }
  }

  /** Slide the last few centimetres while the blade turns flat. */
  private land(i: number, h: number): void {
    const { position: P, velocity: V, turn: Q, rest: R } = this;
    const p = i * 3;
    const q = i * 4;
    this.landing[i] -= h;
    const slow = Math.exp(-h * 8);
    V[p] *= slow;
    V[p + 2] *= slow;
    P[p] += V[p] * h;
    P[p + 2] += V[p + 2] * h;
    const goal = this.floor(P[p], P[p + 2]) + 0.012;
    P[p + 1] += (goal - P[p + 1]) * Math.min(1, h * 12);
    const same = Q[q] * R[q] + Q[q + 1] * R[q + 1] + Q[q + 2] * R[q + 2] + Q[q + 3] * R[q + 3] < 0 ? -1 : 1;
    const k = Math.min(1, h * 14);
    let l = 0;
    for (let c = 0; c < 4; c++) {
      Q[q + c] += (R[q + c] * same - Q[q + c]) * k;
      l += Q[q + c] * Q[q + c];
    }
    l = Math.sqrt(l) || 1;
    for (let c = 0; c < 4; c++) Q[q + c] /= l;
    if (this.landing[i] <= 0) this.settle(i);
  }

  /** Gusts lift leaves off the ground. A share of them is checked every step. */
  private stir(dt: number, wx: number, wz: number, speed: number): void {
    if (this.settled === 0 || speed < 5) return;
    const { position: P, velocity: V, nature: N, rng, lying } = this;
    const checks = Math.min(lying.length, Math.ceil(lying.length * dt * 4));
    for (let n = 0; n < checks && this.room > 0 && lying.length > 0; n++) {
      this.cursor = (this.cursor + 1) % lying.length;
      const i = lying[this.cursor];
      const p = i * 3;
      const along = P[p] * wx + P[p + 2] * wz - this.flow;
      const across = P[p + 2] * wx - P[p] * wz;
      const gust = speed * (0.62 + 0.3 * Math.sin(along * 0.5 + across * 0.35) + 0.2 * Math.sin(along * 1.3 - across * 0.9));
      if (gust < 6 + N[p + 2] * 15 || !rng.chance(0.4)) continue;
      lying[this.cursor] = lying[lying.length - 1];
      lying.pop();
      this.unpile(i);
      this.settled--;
      this.airborne++;
      this.state[i] = LEAF_AIR;
      this.age[i] = Math.min(this.age[i], 25);
      this.touched.add(i);
      P[p + 1] += 0.03;
      V[p] = wx * gust * 0.3;
      V[p + 1] = rng.range(0.5, 1.1) + gust * 0.11 * rng.next();
      V[p + 2] = wz * gust * 0.3;
      this.spin.set([wz * gust * 0.9 + rng.signed() * 4, rng.signed() * 5, -wx * gust * 0.9 + rng.signed() * 4], p);
    }
  }

  /** Lying nearly flat, either face up, propped a little by its neighbours and its own curl. */
  private pickRest(i: number, heading: number, faceDown = this.rng.chance(0.5)): void {
    const { rng } = this;
    const tilt = 0.08 + rng.next() * 0.3 + this.curl[i] * 0.25;
    const lean = rng.range(0, Math.PI * 2);
    const flat: [number, number, number, number] = faceDown ? [Math.SQRT1_2, 0, 0, Math.SQRT1_2] : [-Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    const yaw: [number, number, number, number] = [0, Math.sin(heading / 2), 0, Math.cos(heading / 2)];
    const prop: [number, number, number, number] = [Math.cos(lean) * Math.sin(tilt / 2), 0, Math.sin(lean) * Math.sin(tilt / 2), Math.cos(tilt / 2)];
    this.rest.set(multiply(prop, multiply(yaw, flat)), i * 4);
  }

  private settle(i: number): void {
    const p = i * 3;
    if (this.settled >= this.options.ground) this.remove(this.rng.int(this.lying.length));
    this.state[i] = LEAF_GROUND;
    this.airborne--;
    this.settled++;
    this.lying.push(i);
    const cell = cellOf(this.position[p], this.position[p + 2]);
    this.position[p + 1] = this.floor(this.position[p], this.position[p + 2]) + 0.01 + this.rng.next() * 0.006;
    if (cell >= 0) this.piles[cell]++;
    this.touched.add(i);
  }

  private floor(x: number, z: number): number {
    const cell = cellOf(x, z);
    return cell < 0 ? 0 : Math.min(MAX_PILE, this.piles[cell] * LEAF_THICKNESS);
  }

  private unpile(i: number): void {
    const cell = cellOf(this.position[i * 3], this.position[i * 3 + 2]);
    if (cell >= 0 && this.piles[cell] > 0) this.piles[cell]--;
  }

  /** Take a leaf off the ground for good. */
  private remove(at: number): void {
    const { lying } = this;
    if (lying.length === 0) return;
    const i = lying[at];
    lying[at] = lying[lying.length - 1];
    lying.pop();
    this.unpile(i);
    this.settled--;
    this.state[i] = LEAF_FREE;
    this.free.push(i);
    this.touched.add(i);
  }

  private discard(i: number): void {
    this.airborne--;
    this.state[i] = LEAF_FREE;
    this.free.push(i);
  }
}

type Quat = [number, number, number, number];

function multiply(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

/** Turn a stored quaternion by a small world-space rotation vector. */
function rotate(q: Float32Array, i: number, x: number, y: number, z: number): void {
  const [ax, ay, az, aw] = [q[i], q[i + 1], q[i + 2], q[i + 3]];
  const hx = x * 0.5;
  const hy = y * 0.5;
  const hz = z * 0.5;
  const nx = ax + hx * aw + hy * az - hz * ay;
  const ny = ay + hy * aw + hz * ax - hx * az;
  const nz = az + hz * aw + hx * ay - hy * ax;
  const nw = aw - hx * ax - hy * ay - hz * az;
  const l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw);
  q[i] = nx * l;
  q[i + 1] = ny * l;
  q[i + 2] = nz * l;
  q[i + 3] = nw * l;
}

function randomTurn(rng: Rng, out: Float32Array, i: number): void {
  const a = rng.next();
  const b = rng.next() * Math.PI * 2;
  const c = rng.next() * Math.PI * 2;
  out.set([Math.sqrt(1 - a) * Math.sin(b), Math.sqrt(1 - a) * Math.cos(b), Math.sqrt(a) * Math.sin(c), Math.sqrt(a) * Math.cos(c)], i);
}

function cellOf(x: number, z: number): number {
  const cx = Math.floor(x / CELL + CELLS / 2);
  const cz = Math.floor(z / CELL + CELLS / 2);
  return cx < 0 || cz < 0 || cx >= CELLS || cz >= CELLS ? -1 : cz * CELLS + cx;
}
