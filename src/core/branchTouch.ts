import { fromAxis, type Body } from "./contact";
import type { SwaySolver } from "./sway";

/** Places along a twig that are tested for contact, as shares of its length. */
const TESTS = [0.35, 0.65, 1] as const;
/** Farthest a twig is bent aside, in radians. */
const TWIG_LIMIT = 1.3;
/** Share of an overlap that one substep resolves. */
const RELAX = 0.5;
/** Share of that motion which a branch keeps as momentum. */
const CARRY = 0.3;
const TWIG_DAMPING = 0.13;

const away = new Float64Array(3);

/**
 * Contact of a tree with moving bodies. Joints turn just far enough to let a body pass, as
 * far as the thickness of the wood allows for the force of the body. Twigs swing on a spring of
 * their own. What brings everything back afterwards is the spring of each joint and twig.
 */
export class BranchTouch {
  /** What touches the tree right now, in the space of the tree. */
  bodies: Body[] = [];
  /** Per twig: rotation vector in the frame of its joint, and an unused number. */
  readonly turned: Float32Array;
  /** `turned` before the last step. */
  readonly before: Float32Array;
  /** Whether `turned` or `before` differ from 0. */
  moving = false;

  private readonly sway: SwaySolver;
  private readonly speed: Float32Array;
  private readonly joint: Int32Array;
  private readonly active = new Set<number>();
  /** Rotation of each joint that contacts ask for, their weights, and which joints that concerns. */
  private readonly wish: Float64Array;
  private readonly weight: Float64Array;
  private readonly asked: number[] = [];
  /** Middle and radius of a ball around the tree. */
  private readonly ball: [number, number, number, number];

  constructor(sway: SwaySolver) {
    const { rig } = sway;
    this.sway = sway;
    this.turned = new Float32Array(rig.twigCount * 4);
    this.before = new Float32Array(rig.twigCount * 4);
    this.speed = new Float32Array(rig.twigCount * 3);
    this.joint = new Int32Array(rig.twigCount);
    for (let i = 0; i < rig.nodeTwig.length; i++) this.joint[rig.nodeTwig[i]] = rig.nodeJoint[i];
    this.wish = new Float64Array(rig.jointCount * 3);
    this.weight = new Float64Array(rig.jointCount);
    const middle = [0, 1, 2].map((c) => {
      let low = Infinity;
      let high = -Infinity;
      for (let j = 0; j < rig.jointCount; j++) {
        low = Math.min(low, rig.rest[j * 3 + c]);
        high = Math.max(high, rig.rest[j * 3 + c]);
      }
      return (low + high) / 2;
    });
    let reach = 0;
    for (let j = 0; j < rig.jointCount; j++) reach = Math.max(reach, Math.hypot(...middle.map((m, c) => rig.rest[j * 3 + c] - m)));
    let longest = 0;
    for (let t = 1; t < rig.twigCount; t++) longest = Math.max(longest, rig.twigPivot[t * 4 + 3]);
    this.ball = [middle[0], middle[1], middle[2], reach + longest];
  }

  /** Distance from the surface of a body to the tree, roughly. Negative when it may touch. */
  distance(body: Body): number {
    const [x, y, z, reach] = this.ball;
    return fromAxis(body, 1, x, y, z, away) - body.radius - reach;
  }

  /** Back to the rest pose. */
  reset(): void {
    this.turned.fill(0);
    this.before.fill(0);
    this.speed.fill(0);
    this.active.clear();
  }

  /** Keep the pose that the next steps start from. Call once per frame before `SwaySolver.step`. */
  begin(): void {
    if (this.moving) this.before.set(this.turned);
    this.moving = this.active.size > 0 || this.bodies.length > 0;
  }

  /** @param t how far the bodies have got between the last frame, 0, and this one, 1 */
  step(h: number, t: number): void {
    for (const body of this.bodies) this.bendBranches(body, t);
    this.turnJoints(h);
    for (const body of this.bodies) this.bendTwigs(body, t, h);
    this.swingBack(h);
  }

  private bendBranches(body: Body, t: number): void {
    const { rig, current, compliance } = this.sway;
    const { parent, rest, radius, hang } = rig;
    for (let j = 1; j < rig.jointCount; j++) {
      let [x, y, z] = at(current, j, rest[j * 3], rest[j * 3 + 1], rest[j * 3 + 2]);
      const reach = body.radius + radius[j];
      let l = fromAxis(body, t, x, y, z, away);
      if (hang && hang[j] > 0) {
        // The joints of a vine are far apart, so the places in between are tested as well.
        const [px, py, pz] = pivot(current, rest, parent[j]);
        const [ex, ey, ez] = [x, y, z];
        for (const s of [0.4, 0.7]) {
          const [sx, sy, sz] = [px + (ex - px) * s, py + (ey - py) * s, pz + (ez - pz) * s];
          const near = fromAxis(body, t, sx, sy, sz, away);
          if (near < l) [x, y, z, l] = [sx, sy, sz, near];
        }
        fromAxis(body, t, x, y, z, away);
      }
      const depth = reach - l;
      if (depth <= 0) continue;
      const inv = 1 / Math.max(l, 1e-4);
      const nx = l > 1e-4 ? away[0] * inv : 1;
      const ny = l > 1e-4 ? away[1] * inv : 0;
      const nz = l > 1e-4 ? away[2] * inv : 0;
      // How far the point moves per newton, summed over every joint below it.
      let give = 0;
      for (let a = j; a > 0; a = parent[a]) {
        const [px, py, pz] = pivot(current, rest, parent[a]);
        const cx = (y - py) * nz - (z - pz) * ny;
        const cy = (z - pz) * nx - (x - px) * nz;
        const cz = (x - px) * ny - (y - py) * nx;
        give += compliance[a] * (cx * cx + cy * cy + cz * cz);
      }
      if (give * body.force < 1e-5) continue;
      const force = Math.min(depth / give, body.force);
      for (let a = j; a > 0; a = parent[a]) {
        const [px, py, pz] = pivot(current, rest, parent[a]);
        const k = compliance[a];
        const v = turnBack(
          current,
          parent[a],
          ((y - py) * nz - (z - pz) * ny) * k,
          ((z - pz) * nx - (x - px) * nz) * k,
          ((x - px) * ny - (y - py) * nx) * k,
        );
        const size = Math.hypot(v[0], v[1], v[2]);
        if (size * body.force < 1e-7) continue;
        // Wood stops giving way where it would push back harder than the body does.
        const { theta } = this.sway;
        const bent = (theta[a * 3] * v[0] + theta[a * 3 + 1] * v[1] + theta[a * 3 + 2] * v[2]) / size;
        const turn = Math.min(size * force, Math.max(0, size * body.force - bent));
        if (turn <= 0) continue;
        if (this.weight[a] === 0) this.asked.push(a);
        this.weight[a] += turn;
        for (let c = 0; c < 3; c++) this.wish[a * 3 + c] += (v[c] / size) * turn * turn;
      }
    }
  }

  private turnJoints(h: number): void {
    const { theta, omega, limit, rate } = this.sway;
    for (const j of this.asked) {
      // Several contacts on one limb mostly ask for the same turn, so the largest ones decide.
      const share = RELAX / this.weight[j];
      const most = Math.max(limit[j] * 2.5, Math.hypot(theta[j * 3], theta[j * 3 + 1], theta[j * 3 + 2]));
      for (let c = 0; c < 3; c++) {
        const d = this.wish[j * 3 + c] * share;
        theta[j * 3 + c] += d;
        omega[j * 3 + c] += (d / h) * CARRY;
        this.wish[j * 3 + c] = 0;
      }
      this.weight[j] = 0;
      cap(theta, j * 3, most);
      cap(omega, j * 3, most * rate[j] * 1.5);
    }
    this.asked.length = 0;
  }

  private bendTwigs(body: Body, t: number, h: number): void {
    const { turned, speed, joint } = this;
    const { rig, current } = this.sway;
    for (let i = 1; i < rig.twigCount; i++) {
      const t4 = i * 4;
      const length = rig.twigPivot[t4 + 3];
      const j = joint[i];
      const px = rig.twigPivot[t4];
      const py = rig.twigPivot[t4 + 1];
      const pz = rig.twigPivot[t4 + 2];
      const foot = at(current, j, px, py, pz);
      const bundle = Math.min(0.25, length * 0.22);
      if (fromAxis(body, t, foot[0], foot[1], foot[2], away) > body.radius + bundle + length) continue;
      const rx = turned[t4];
      const ry = turned[t4 + 1];
      const rz = turned[t4 + 2];
      let deepest = 0;
      let ax = 0;
      let ay = 0;
      let az = 0;
      for (const s of TESTS) {
        const d = bend(rig.twigDir[t4] * s * length, rig.twigDir[t4 + 1] * s * length, rig.twigDir[t4 + 2] * s * length, rx * s, ry * s, rz * s);
        const p = at(current, j, px + d[0], py + d[1], pz + d[2]);
        const l = fromAxis(body, t, p[0], p[1], p[2], away);
        const depth = body.radius + bundle * s - l;
        if (depth <= 0) continue;
        const inv = 1 / Math.max(l, 1e-4);
        const n = turnBack(current, j, away[0] * inv, away[1] * inv, away[2] * inv);
        const cx = d[1] * n[2] - d[2] * n[1];
        const cy = d[2] * n[0] - d[0] * n[2];
        const cz = d[0] * n[1] - d[1] * n[0];
        // Pushed along its own length a twig has no lever. It slips to the side it leans to.
        const lever = Math.max(Math.hypot(cx, cy, cz), s * length * 0.35);
        const angle = depth / (lever * s);
        if (angle <= deepest) continue;
        deepest = angle;
        ax = (cx / lever) * angle;
        ay = (cy / lever) * angle;
        az = (cz / lever) * angle;
      }
      if (deepest === 0) continue;
      this.active.add(i);
      const move = Math.min(1, 0.5 / deepest) * RELAX;
      [ax, ay, az].forEach((v, c) => {
        turned[t4 + c] += v * move;
        speed[i * 3 + c] += ((v * move) / h) * CARRY;
      });
      cap(turned, t4, TWIG_LIMIT);
      cap(speed, i * 3, 14);
    }
  }

  private swingBack(h: number): void {
    const { turned, speed, active } = this;
    const { twigPivot } = this.sway.rig;
    for (const i of active) {
      const w = Math.PI * 2 * (0.5 + 1.5 / (0.35 + twigPivot[i * 4 + 3]));
      const inv = 1 / (1 + 2 * TWIG_DAMPING * w * h + h * h * w * w);
      let most = 0;
      for (let c = 0; c < 3; c++) {
        const v = (speed[i * 3 + c] - h * w * w * turned[i * 4 + c]) * inv;
        speed[i * 3 + c] = v;
        turned[i * 4 + c] += v * h;
        most = Math.max(most, Math.abs(turned[i * 4 + c]), Math.abs(v) * 0.1);
      }
      cap(turned, i * 4, TWIG_LIMIT);
      if (most > 5e-4) continue;
      turned.fill(0, i * 4, i * 4 + 3);
      speed.fill(0, i * 3, i * 3 + 3);
      active.delete(i);
    }
  }

  /** Hit the branches around a place, all in the space of the tree. The impulse is in newton seconds. */
  push(x: number, y: number, z: number, jx: number, jy: number, jz: number, radius: number): void {
    const strength = Math.hypot(jx, jy, jz);
    if (!(strength > 0)) return;
    const { rig, current, compliance, rate, limit, omega } = this.sway;
    const near: [number, number, number, number, number][] = [];
    let sum = 0;
    for (let j = 1; j < rig.jointCount; j++) {
      const p = at(current, j, rig.rest[j * 3], rig.rest[j * 3 + 1], rig.rest[j * 3 + 2]);
      const d = Math.hypot(p[0] - x, p[1] - y, p[2] - z) / (radius + rig.radius[j]);
      if (d >= 1) continue;
      near.push([j, 1 - d * d, ...p]);
      sum += 1 - d * d;
    }
    for (const [j, w, qx, qy, qz] of near) {
      const share = w / sum;
      for (let a = j; a > 0; a = rig.parent[a]) {
        const [px, py, pz] = pivot(current, rig.rest, rig.parent[a]);
        // A joint of stiffness 1 / k that swings at w has the inertia 1 / (k w²).
        const k = compliance[a] * rate[a] * rate[a] * share;
        const v = turnBack(current, rig.parent[a], ((qy - py) * jz - (qz - pz) * jy) * k, ((qz - pz) * jx - (qx - px) * jz) * k, ((qx - px) * jy - (qy - py) * jx) * k);
        // Thin stems would fold up completely. They give a lot at first and then hold.
        const most = limit[a] * rate[a] * 0.5;
        const soft = most / (most + Math.hypot(v[0], v[1], v[2]));
        for (let c = 0; c < 3; c++) omega[a * 3 + c] += v[c] * soft;
        cap(omega, a * 3, most);
      }
    }
    // Twigs are so light that any blow carries them along. A stronger one only gets them closer to their limit.
    const kick = (12 * strength) / (strength + 18) / strength;
    for (let i = 1; i < rig.twigCount; i++) {
      const t4 = i * 4;
      const j = this.joint[i];
      const half = rig.twigPivot[t4 + 3] * 0.5;
      const dir = [rig.twigDir[t4], rig.twigDir[t4 + 1], rig.twigDir[t4 + 2]];
      const p = at(current, j, rig.twigPivot[t4] + dir[0] * half, rig.twigPivot[t4 + 1] + dir[1] * half, rig.twigPivot[t4 + 2] + dir[2] * half);
      const d = Math.hypot(p[0] - x, p[1] - y, p[2] - z) / (radius + half);
      if (d >= 1) continue;
      const share = (1 - d * d) * kick;
      const v = turnBack(current, j, jx * share, jy * share, jz * share);
      this.speed[i * 3] += dir[1] * v[2] - dir[2] * v[1];
      this.speed[i * 3 + 1] += dir[2] * v[0] - dir[0] * v[2];
      this.speed[i * 3 + 2] += dir[0] * v[1] - dir[1] * v[0];
      cap(this.speed, i * 3, 14);
      this.active.add(i);
    }
  }
}

type Vec = [number, number, number];

/** Rest space to tree space for a point that moves with a joint. */
function at(pose: Float32Array, joint: number, x: number, y: number, z: number): Vec {
  const c = joint * 8;
  const qx = pose[c];
  const qy = pose[c + 1];
  const qz = pose[c + 2];
  const qw = pose[c + 3];
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  return [x + qw * tx + qy * tz - qz * ty + pose[c + 4], y + qw * ty + qz * tx - qx * tz + pose[c + 5], z + qw * tz + qx * ty - qy * tx + pose[c + 6]];
}

/** The point that everything above a joint turns around. */
const pivot = (pose: Float32Array, rest: Float32Array, joint: number): Vec => at(pose, joint, rest[joint * 3], rest[joint * 3 + 1], rest[joint * 3 + 2]);

/** Turn a direction from tree space into the frame of a joint. */
function turnBack(pose: Float32Array, joint: number, x: number, y: number, z: number): Vec {
  const c = joint * 8;
  const qx = -pose[c];
  const qy = -pose[c + 1];
  const qz = -pose[c + 2];
  const qw = pose[c + 3];
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx];
}

/** Turn a vector by a rotation vector. */
function bend(x: number, y: number, z: number, rx: number, ry: number, rz: number): Vec {
  const a = Math.hypot(rx, ry, rz);
  if (a < 1e-6) return [x, y, z];
  const kx = rx / a;
  const ky = ry / a;
  const kz = rz / a;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const d = (kx * x + ky * y + kz * z) * (1 - c);
  return [x * c + (ky * z - kz * y) * s + kx * d, y * c + (kz * x - kx * z) * s + ky * d, z * c + (kx * y - ky * x) * s + kz * d];
}

function cap(list: Float32Array, i: number, most: number): void {
  const l = Math.hypot(list[i], list[i + 1], list[i + 2]);
  if (l <= most) return;
  for (let c = 0; c < 3; c++) list[i + c] *= most / l;
}
