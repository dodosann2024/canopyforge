import { PART, partLeaves } from "./contact";
import type { BranchTouch } from "./branchTouch";
import type { WindRig } from "./rig";

/** Tuning shared by the simulation, the vertex shader and `pointAt`. */
export const TWIG = {
  /** Pressure response of a twig, per (m/s)². */
  flex: 0.0042,
  /** Share of the angle to the wind that a fully loaded twig gives up. */
  stream: 0.86,
  /** Whip amplitude in radians per m/s, and its cap. */
  whip: 0.0135,
  whipMax: 0.3,
} as const;

/** Lean of a vine in strong wind in radians, how soon it gets there, per (m/s)², how much a stretch follows the one above, and how far it swings about its lean. */
const VINE = { lean: 0.75, flex: 0.0075, follow: 0.45, swing: 0.3 } as const;

const AIR = 0.6;
const DRAG = 0.42;
/** Effective stiffness of green wood in bending, Pa. */
const STIFFNESS = 3.6e9;
const HISTORY = 256;
const HISTORY_STEP = 1 / 60;
const SUBSTEP = 1 / 60;

/**
 * Branch dynamics.
 *
 * Every joint is a damped rotational spring. Drag on the leaf area above it
 * pushes it downwind, thickness holds it back, and the rotation is inherited
 * by everything further out. Torque uses the bent lever, so a branch that has
 * already swung downwind is loaded less, the way real crowns streamline.
 */
export class SwaySolver {
  /** The rig it was built for. */
  readonly rig: WindRig;
  /**
   * 8 floats per joint: rotation quaternion xyzw, translation xyz, local wind speed.
   * A rest-space point p moves to rotate(q, p) + t.
   */
  readonly current: Float32Array;
  /** `current` as it was before the last step. */
  readonly previous: Float32Array;
  /** Distance-like phase that runs faster in stronger wind. Drives flutter. */
  flow = 0;
  /** `flow` as it was before the last step. */
  previousFlow = 0;
  /** Extra weight hanging on each joint in newtons, such as snow or rain water. Unset means none. */
  weight: Float32Array | null = null;
  /** Extra droop of the twigs on each joint in radians. Unset means none. */
  droop: Float32Array | null = null;
  /** Leaf area the wind can push on, 1 for a full crown. */
  foliage = 1;
  /** Unit wind direction, horizontal. */
  readonly direction = new Float32Array([1, 0, 0]);
  /** Wind speed at a place in the space of the tree. Unset means the gusts and eddies of the solver itself. */
  air: ((x: number, y: number, z: number) => number) | null = null;
  /** @internal What pushes the branches aside. Unset means nothing ever has. */
  touch: BranchTouch | null = null;

  /** @internal Rotation of each joint relative to its parent, in the parent's frame, and its speed. Vines have theirs in the space of the tree. */
  readonly theta: Float32Array;
  /** @internal */
  readonly omega: Float32Array;
  /** @internal Radians per newton metre. */
  readonly compliance: Float32Array;
  /** @internal Natural frequency in rad/s. */
  readonly rate: Float32Array;
  /** @internal Angle that wind alone never exceeds. */
  readonly limit: Float32Array;
  private readonly calm: Float32Array;
  private readonly history = new Float32Array(HISTORY);
  private head = 0;
  private travel = 0;
  private lag = 0;
  private leftover = 0;
  private started = false;
  private felt: Float32Array | null = null;

  constructor(rig: WindRig) {
    this.rig = rig;
    const n = rig.jointCount;
    this.current = new Float32Array(n * 8);
    this.previous = new Float32Array(n * 8);
    this.theta = new Float32Array(n * 3);
    this.omega = new Float32Array(n * 3);
    this.compliance = new Float32Array(n);
    this.rate = new Float32Array(n);
    this.limit = new Float32Array(n);
    this.calm = new Float32Array(n);
    for (let j = 1; j < n; j++) {
      const p = rig.parent[j];
      const r = Math.max(0.004, (rig.radius[j] + rig.radius[p]) * 0.5);
      const length = Math.hypot(
        rig.rest[j * 3] - rig.rest[p * 3],
        rig.rest[j * 3 + 1] - rig.rest[p * 3 + 1],
        rig.rest[j * 3 + 2] - rig.rest[p * 3 + 2],
      );
      this.compliance[j] = (length * 4) / (Math.PI * STIFFNESS * r * r * r * r);
      this.limit[j] = Math.min(0.24, 0.062 + 0.0055 / r) * (length / 0.13);
      // Long heavy limbs swing slowly, short thin ones fast.
      const span = rig.chain[j] * length;
      const hertz = Math.min(3.6, 0.44 + 1.9 / (0.55 + span));
      this.rate[j] = hertz * Math.PI * 2;
      // Large limbs average out small eddies.
      this.calm[j] = 1 / (1 + rig.sail[j] * 0.05);
      const hang = rig.hang?.[j] ?? 0;
      if (hang > 0) {
        // A vine is a chain of pendulums. Its own weight brings it back, and the lower end is the liveliest.
        this.compliance[j] = 0.006 / length;
        this.limit[j] = 0.5;
        this.rate[j] = Math.PI * 2 * Math.min(0.9, Math.max(0.15, 0.5 / Math.sqrt(hang)));
        this.calm[j] = 0.8;
      }
    }
    this.reset();
  }

  /** Back to the rest pose. */
  reset(): void {
    this.theta.fill(0);
    this.omega.fill(0);
    this.current.fill(0);
    for (let j = 0; j < this.rig.jointCount; j++) this.current[j * 8 + 3] = 1;
    this.previous.set(this.current);
    this.started = false;
    this.leftover = 0;
    this.touch?.reset();
  }

  /** How fast a joint is turning relative to its parent, rad/s. */
  shake(joint: number): number {
    return Math.hypot(this.omega[joint * 3], this.omega[joint * 3 + 1], this.omega[joint * 3 + 2]);
  }

  /** Set the horizontal wind direction. It does not have to be a unit vector. */
  setDirection(x: number, z: number): void {
    const l = Math.hypot(x, z) || 1;
    this.direction[0] = x / l;
    this.direction[2] = z / l;
  }

  /**
   * Advance the simulation.
   * @param dt seconds since the last call
   * @param speed wind speed in m/s at the upwind edge of the crown
   * @param scale 0..1 load factor, below 1 while the tree is still growing
   */
  step(dt: number, speed: number, scale = 1): void {
    this.previous.set(this.current);
    this.previousFlow = this.flow;
    if (!this.started) {
      this.history.fill(speed);
      this.started = true;
    }
    const span = Math.min(dt, 0.25);
    if (span <= 0) return;
    const { air, rig } = this;
    if (air) {
      this.felt ??= new Float32Array(rig.jointCount);
      for (let j = 1; j < rig.jointCount; j++) this.felt[j] = air(rig.rest[j * 3], rig.rest[j * 3 + 1], rig.rest[j * 3 + 2]);
    }
    const steps = Math.max(1, Math.ceil(span / SUBSTEP - 1e-3));
    for (let i = 0; i < steps; i++) {
      this.touch?.step(span / steps, (i + 1) / steps);
      this.substep(span / steps, speed, scale);
    }
  }

  /** Wind speed at a place in the space of the tree, as the branches there feel it. */
  windAt(x: number, y: number, z: number): number {
    return this.air ? this.air(x, y, z) : this.breeze(x, y, z, 1);
  }

  /** Gusts sweep across the crown, with eddies carried along by the flow. */
  private breeze(x: number, y: number, z: number, calm: number): number {
    const { direction, history } = this;
    const wx = direction[0];
    const wz = direction[2];
    const along = x * wx + z * wz;
    const across = z * wx - x * wz;
    const delay = Math.min(HISTORY - 2, Math.max(0, (along + 9) * this.lag));
    const whole = Math.floor(delay);
    const a = history[(this.head - whole + HISTORY) % HISTORY];
    const b = history[(this.head - whole - 1 + HISTORY) % HISTORY];
    const base = a + (b - a) * (delay - whole);
    const run = along - this.travel;
    const eddy =
      Math.sin(run * 0.52 + across * 0.31 + y * 0.2) * 0.55 +
      Math.sin(run * 1.13 - across * 0.83 + y * 0.47 + 1.3) * 0.35 * calm +
      Math.sin(run * 2.61 + across * 1.7 - y * 1.1 + 4.1) * 0.3 * calm;
    const height = 0.55 + 0.45 * Math.min(1, y / 9);
    return Math.max(0, base * height * (1 + eddy * 0.42));
  }

  private substep(h: number, speed: number, scale: number): void {
    const { rig, theta, omega, current, direction, history } = this;
    // The history has its own fixed rate, independent of the frame rate.
    this.leftover += h;
    while (this.leftover >= HISTORY_STEP - 1e-6) {
      this.leftover -= HISTORY_STEP;
      this.head = (this.head + 1) % HISTORY;
      history[this.head] = speed;
    }
    this.travel += (speed * 0.8 + 0.6) * h;
    this.flow += (0.55 + speed * 0.052) * h;
    const wx = direction[0];
    const wz = direction[2];
    this.lag = 1 / (Math.max(5, speed) * HISTORY_STEP);
    const air = this.air ? this.felt : null;
    const { hang } = rig;

    for (let j = 1; j < rig.jointCount; j++) {
      const p = rig.parent[j];
      const j3 = j * 3;
      const p3 = p * 3;
      const pq = p * 8;
      const qx = current[pq];
      const qy = current[pq + 1];
      const qz = current[pq + 2];
      const qw = current[pq + 3];

      const u = air ? air[j] : this.breeze(rig.rest[j3], rig.rest[j3 + 1], rig.rest[j3 + 2], this.calm[j]);

      // Lever, bent by the parent and by this joint's own rotation.
      let lx = rig.lever[j3];
      let ly = rig.lever[j3 + 1];
      let lz = rig.lever[j3 + 2];
      const ox = current[j * 8];
      const oy = current[j * 8 + 1];
      const oz = current[j * 8 + 2];
      const ow = current[j * 8 + 3];
      let tx = 2 * (oy * lz - oz * ly);
      let ty = 2 * (oz * lx - ox * lz);
      let tz = 2 * (ox * ly - oy * lx);
      const bx = lx + ow * tx + oy * tz - oz * ty;
      const by = ly + ow * ty + oz * tx - ox * tz;
      const bz = lz + ow * tz + ox * ty - oy * tx;

      // Drag grows a little slower than u² because leaves fold in strong wind.
      const force = (AIR * DRAG * u * u * rig.sail[j] * this.foliage) / (1 + u * 0.035);
      // torque = lever × force, wind has no vertical part
      let mx = by * wz * force;
      const my = (bz * wx - bx * wz) * force;
      let mz = -by * wx * force;
      const hangs = hang !== undefined && hang[j] > 0;
      if (hangs) {
        const phase = rig.rest[j3] * 1.9 + rig.rest[j3 + 2] * 2.7;
        const lean = VINE.lean * (1 - Math.exp(-u * u * VINE.flex)) * (0.85 + 0.15 * Math.sin(phase * 3.1)) * scale;
        // It never hangs still in moving air, and the lower end comes after the upper one.
        const beat = this.flow * (1.5 + 0.25 * Math.sin(phase)) + phase + rig.rest[j3 + 1] * 0.25;
        const along = lean * (1 + VINE.swing * Math.sin(beat)) + 0.004 * u * Math.sin(beat * 0.7);
        const aside = (lean * VINE.swing + 0.004 * u) * Math.sin(beat * 0.83 + phase);
        mx = -wz * along - wx * aside;
        mz = wx * along - wz * aside;
      } else if (this.weight) {
        mx += bz * this.weight[j];
        mz -= bx * this.weight[j];
      }
      // into the parent's frame
      tx = 2 * (-qy * mz + qz * my);
      ty = 2 * (-qz * mx + qx * mz);
      tz = 2 * (-qx * my + qy * mx);
      let cx = mx + qw * tx - qy * tz + qz * ty;
      let cy = my + qw * ty - qz * tx + qx * tz;
      let cz = mz + qw * tz - qx * ty + qy * tx;
      if (hangs) {
        // It leans out of the vertical, whatever the bough it hangs from does, so its angle is not relative to that.
        const follow = hang[p] > 0 ? VINE.follow : 0;
        cx = mx + (theta[p3] - mx) * follow;
        cy = theta[p3 + 1] * follow;
        cz = mz + (theta[p3 + 2] - mz) * follow;
      }

      const k = this.compliance[j] * scale;
      const goal = Math.hypot(cx, cy, cz) * k;
      const limit = this.limit[j];
      const soft = hangs ? 1 : goal > 1e-9 ? (k * limit) / (limit + goal) : 0;

      const w = this.rate[j];
      const damping = 2 * w * (0.16 + Math.min(0.3, u * 0.008));
      const inv = 1 / (1 + h * damping + h * h * w * w);
      const stiff = h * w * w;
      omega[j3] = (omega[j3] + stiff * (cx * soft - theta[j3])) * inv;
      omega[j3 + 1] = (omega[j3 + 1] + stiff * (cy * soft - theta[j3 + 1])) * inv;
      omega[j3 + 2] = (omega[j3 + 2] + stiff * (cz * soft - theta[j3 + 2])) * inv;
      theta[j3] += omega[j3] * h;
      theta[j3 + 1] += omega[j3 + 1] * h;
      theta[j3 + 2] += omega[j3 + 2] * h;

      // q = parent * exp(theta), small-angle exponential then normalise.
      const ex = theta[j3] * 0.5;
      const ey = theta[j3 + 1] * 0.5;
      const ez = theta[j3 + 2] * 0.5;
      let nx = hangs ? ex : qw * ex + qx + qy * ez - qz * ey;
      let ny = hangs ? ey : qw * ey + qy + qz * ex - qx * ez;
      let nz = hangs ? ez : qw * ez + qz + qx * ey - qy * ex;
      let nw = hangs ? 1 : qw - qx * ex - qy * ey - qz * ez;
      const inl = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw);
      nx *= inl;
      ny *= inl;
      nz *= inl;
      nw *= inl;

      // Joint position in world, then store the translation that maps rest to world:
      // t = P_parent + rotate(q, rest - rest_parent) - rotate(q, rest) = P_parent - rotate(q, rest_parent)
      lx = rig.rest[p3];
      ly = rig.rest[p3 + 1];
      lz = rig.rest[p3 + 2];
      tx = 2 * (qy * lz - qz * ly);
      ty = 2 * (qz * lx - qx * lz);
      tz = 2 * (qx * ly - qy * lx);
      const px = lx + qw * tx + qy * tz - qz * ty + current[pq + 4];
      const py = ly + qw * ty + qz * tx - qx * tz + current[pq + 5];
      const pz = lz + qw * tz + qx * ty - qy * tx + current[pq + 6];
      tx = 2 * (ny * lz - nz * ly);
      ty = 2 * (nz * lx - nx * lz);
      tz = 2 * (nx * ly - ny * lx);
      const c = j * 8;
      current[c] = nx;
      current[c + 1] = ny;
      current[c + 2] = nz;
      current[c + 3] = nw;
      current[c + 4] = px - (lx + nw * tx + ny * tz - nz * ty);
      current[c + 5] = py - (ly + nw * ty + nz * tx - nx * tz);
      current[c + 6] = pz - (lz + nw * tz + nx * ty - ny * tx);
      // Twigs react to a slightly smoothed copy of the local wind.
      current[c + 7] += (u * scale - current[c + 7]) * Math.min(1, h * 9);
    }
  }

  /** World position of a rest-space point bound to `joint` and `twig`. Mirrors the vertex shader. */
  pointAt(joint: number, twig: number, x: number, y: number, z: number): [number, number, number] {
    const { current, rig, direction } = this;
    const c = joint * 8;
    const q: Quat = [current[c], current[c + 1], current[c + 2], current[c + 3]];
    let p: Vec = [x, y, z];
    let free = 0;
    if (twig > 0) {
      const t = twig * 4;
      const pivot: Vec = [rig.twigPivot[t], rig.twigPivot[t + 1], rig.twigPivot[t + 2]];
      const dir: Vec = [rig.twigDir[t], rig.twigDir[t + 1], rig.twigDir[t + 2]];
      const phase = rig.twigDir[t + 3];
      const u = current[c + 7];
      const w = turn([-q[0], -q[1], -q[2], q[3]], [direction[0], 0, direction[2]]);
      const axis = unit([dir[1] * w[2] - dir[2] * w[1] + 1e-4, dir[2] * w[0] - dir[0] * w[2], dir[0] * w[1] - dir[1] * w[0]]);
      const open = Math.acos(Math.min(1, Math.max(-1, dir[0] * w[0] + dir[1] * w[1] + dir[2] * w[2])));
      const load = 1 - Math.exp(-u * u * TWIG.flex);
      const amp = Math.min(TWIG.whipMax, u * TWIG.whip);
      const beat = this.flow * 9;
      const d: Vec = [x - pivot[0], y - pivot[1], z - pivot[2]];
      const s = Math.min(1, Math.hypot(...d) / rig.twigPivot[t + 3]);
      const angle = s * (open * load * TWIG.stream + amp * (Math.sin(beat + phase) + 0.45 * Math.sin(beat * 1.83 + phase * 2.7)));
      const sway = s * amp * 0.7 * Math.sin(beat * 0.77 + phase * 1.9);
      const side: Vec = [axis[1] * dir[2] - axis[2] * dir[1], axis[2] * dir[0] - axis[0] * dir[2], axis[0] * dir[1] - axis[1] * dir[0]];
      const h = angle * 0.5;
      const chord = Math.abs(h) < 1e-3 ? 1 : Math.sin(h) / h;
      const r = spin(spin(d, axis, h), side, sway * 0.5);
      p = [pivot[0] + r[0] * chord, pivot[1] + r[1] * chord, pivot[2] + r[2] * chord];
      const hang = this.droop ? this.droop[joint] * s : 0;
      if (hang !== 0) {
        const down = turn([-q[0], -q[1], -q[2], q[3]], [0, -1, 0]);
        const over: Vec = [dir[1] * down[2] - dir[2] * down[1], dir[2] * down[0] - dir[0] * down[2], dir[0] * down[1] - dir[1] * down[0]];
        const lever = Math.hypot(...over);
        if (lever > 1e-3) {
          const b = spin([p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]], [over[0] / lever, over[1] / lever, over[2] / lever], hang * lever);
          p = [pivot[0] + b[0], pivot[1] + b[1], pivot[2] + b[2]];
        }
      }
      if (this.touch) {
        const { turned } = this.touch;
        const v: Vec = [turned[twig * 4], turned[twig * 4 + 1], turned[twig * 4 + 2]];
        const by = Math.hypot(...v);
        if (by > 1e-5) {
          const b = spin([p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]], [v[0] / by, v[1] / by, v[2] / by], by * s);
          p = [pivot[0] + b[0], pivot[1] + b[1], pivot[2] + b[2]];
        }
        free = Math.min(1, s / PART.root);
      }
    }
    const r = turn(q, p);
    const out: Vec = [r[0] + current[c + 4], r[1] + current[c + 5], r[2] + current[c + 6]];
    if (free > 0) partLeaves(this.touch!.bodies, out, free);
    return out;
  }
}

type Vec = [number, number, number];
type Quat = [number, number, number, number];

function turn(q: Quat, v: Vec): Vec {
  const tx = 2 * (q[1] * v[2] - q[2] * v[1]);
  const ty = 2 * (q[2] * v[0] - q[0] * v[2]);
  const tz = 2 * (q[0] * v[1] - q[1] * v[0]);
  return [
    v[0] + q[3] * tx + q[1] * tz - q[2] * ty,
    v[1] + q[3] * ty + q[2] * tx - q[0] * tz,
    v[2] + q[3] * tz + q[0] * ty - q[1] * tx,
  ];
}

function unit(v: Vec): Vec {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function spin(v: Vec, k: Vec, a: number): Vec {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c);
  return [
    v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d,
    v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d,
    v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d,
  ];
}
