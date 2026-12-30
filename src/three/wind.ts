import type { TreeNode } from "../core/types";

/**
 * Hierarchical wind. Each segment springs toward a downwind bend; children are
 * rebuilt from the already-moved parent so motion travels outward with lag.
 * Segment length is preserved, so limbs stream without stretching.
 */
export class WindSolver {
  readonly count: number;
  readonly rest: Float32Array;
  readonly now: Float32Array;
  readonly parents: Int32Array;
  readonly radius: Float32Array;
  readonly order: Float32Array;
  readonly phase: Float32Array;
  readonly bend: Float32Array;
  readonly bendVel: Float32Array;
  readonly sway: Float32Array;
  readonly swayVel: Float32Array;
  readonly alive: Uint8Array;
  readonly along: Float32Array;

  constructor(nodes: TreeNode[]) {
    this.count = nodes.length;
    this.rest = new Float32Array(this.count * 3);
    this.now = new Float32Array(this.count * 3);
    this.parents = new Int32Array(this.count);
    this.radius = new Float32Array(this.count);
    this.order = new Float32Array(this.count);
    this.phase = new Float32Array(this.count);
    this.bend = new Float32Array(this.count);
    this.bendVel = new Float32Array(this.count);
    this.sway = new Float32Array(this.count);
    this.swayVel = new Float32Array(this.count);
    this.alive = new Uint8Array(this.count);
    this.along = new Float32Array(this.count);
    this.setRest(nodes);
  }

  setRest(nodes: TreeNode[]): void {
    for (let i = 0; i < this.count; i++) {
      const n = nodes[i];
      this.rest[i * 3] = n.x;
      this.rest[i * 3 + 1] = n.y;
      this.rest[i * 3 + 2] = n.z;
      this.now[i * 3] = n.x;
      this.now[i * 3 + 1] = n.y;
      this.now[i * 3 + 2] = n.z;
      this.parents[i] = n.parent;
      this.radius[i] = Math.max(n.radius, 0.002);
      this.order[i] = n.order;
      this.along[i] = Math.hypot(n.x, n.z);
      this.phase[i] = (i * 12.9898) % (Math.PI * 2);
      this.alive[i] = n.alive ? 1 : 0;
    }
  }

  reset(): void {
    this.now.set(this.rest);
    this.bend.fill(0);
    this.bendVel.fill(0);
    this.sway.fill(0);
    this.swayVel.fill(0);
  }

  step(dt: number, wind: number, time: number, dirX = 1, dirZ = 0.22): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    const wx = dirX / len;
    const wz = dirZ / len;
    const sx = -wz;
    const sz = wx;
    const speed = Math.max(0, wind);
    this.now[0] = this.rest[0];
    this.now[1] = this.rest[1];
    this.now[2] = this.rest[2];

    const h = Math.min(dt, 0.033);
    // A gust crosses the crown instead of hitting every branch at once.
    const travel = Math.max(9, speed * 0.85 + 6);

    for (let i = 1; i < this.count; i++) {
      const p = this.parents[i];
      if (p < 0) continue;
      const r = this.radius[i];
      const order = this.order[i];
      const along = this.rest[i * 3] * wx + this.rest[i * 3 + 2] * wz;
      const localT = time - along / travel;
      const turb =
        0.62 +
        0.38 * Math.sin(localT * 1.35 + this.phase[i] * 0.15) * Math.sin(localT * 0.41 + 1.1);
      const localSpeed = speed * turb;
      // Forks stay order 0, so only the upright stem is treated as trunk.
      const trunk = order < 0.5 && this.along[i] < 0.85 && r > 0.035;
      // Thin, high-order wood is flexible; the trunk barely yields.
      const flex = trunk ? 0.022 : Math.min(3.1, Math.max(0.06, 0.028 / r)) * (0.7 + order * 0.18);
      const stiff = trunk ? 110 + r * 1600 : 7 + r * r * 14000 + r * 120;
      const damp = trunk ? 9 + r * 34 : 1.7 + r * 22 + order * 0.28;
      const drag = (localSpeed * localSpeed) / 110;
      const leanCap = trunk ? 0.055 : Math.min(1.45, 0.62 + order * 0.16);
      const lean = Math.min(leanCap, drag * flex * (1.1 + order * 0.1));
      const freq = trunk ? 0.38 : 0.7 + order * 0.85 + (1 - Math.min(1, r * 14)) * 2.8;
      const oscAmp = Math.min(trunk ? 0.01 : 0.28, localSpeed * 0.007) * flex;
      const osc =
        Math.sin(localT * freq + this.phase[i]) * oscAmp +
        Math.sin(localT * freq * 1.83 + this.phase[i] * 1.7) * oscAmp * 0.42;
      const target = lean + osc;
      const acc = (target - this.bend[i]) * stiff - this.bendVel[i] * damp;
      this.bendVel[i] += acc * h;
      this.bend[i] += this.bendVel[i] * h;
      const bendMax = trunk ? 0.05 : 1.28;
      this.bend[i] = Math.max(-0.18, Math.min(bendMax, this.bend[i]));

      const sideTarget =
        Math.sin(localT * (freq * 0.73) + this.phase[i] * 1.3) * oscAmp * (trunk ? 0.25 : 0.7);
      const sideAcc = (sideTarget - this.sway[i]) * stiff * 0.85 - this.swayVel[i] * damp;
      this.swayVel[i] += sideAcc * h;
      this.sway[i] += this.swayVel[i] * h;
      this.sway[i] = Math.max(-0.35, Math.min(0.35, this.sway[i]));

      const rx = this.rest[i * 3] - this.rest[p * 3];
      const ry = this.rest[i * 3 + 1] - this.rest[p * 3 + 1];
      const rz = this.rest[i * 3 + 2] - this.rest[p * 3 + 2];
      const seg = Math.hypot(rx, ry, rz) || 1e-4;
      const b = this.bend[i];
      const s = this.sway[i];
      const droop = Math.abs(b) * (trunk ? 0.012 : 0.07 + Math.min(0.16, localSpeed * 0.0034));
      const dx = rx + wx * b * seg + sx * s * seg;
      const dy = ry - droop * seg;
      const dz = rz + wz * b * seg + sz * s * seg;
      const bent = Math.hypot(dx, dy, dz) || 1e-4;
      const scale = seg / bent;
      this.now[i * 3] = this.now[p * 3] + dx * scale;
      const restY = this.rest[i * 3 + 1];
      const floorY = trunk ? 0.01 : Math.max(0.55, restY - 0.85);
      this.now[i * 3 + 1] = Math.max(floorY, this.now[p * 3 + 1] + dy * scale);
      this.now[i * 3 + 2] = this.now[p * 3 + 2] + dz * scale;
    }
  }
}
