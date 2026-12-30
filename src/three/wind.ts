import type { TreeNode } from "../core/types";

/** Hierarchical wind: each segment springs toward a downwind bend, children inherit the parent. */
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
  readonly alive: Uint8Array;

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
    this.alive = new Uint8Array(this.count);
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
      this.phase[i] = ((i * 12.9898) % (Math.PI * 2));
      this.alive[i] = n.alive ? 1 : 0;
    }
  }

  reset(): void {
    this.now.set(this.rest);
    this.bend.fill(0);
    this.bendVel.fill(0);
  }

  step(dt: number, wind: number, time: number, dirX = 1, dirZ = 0.22): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    const wx = dirX / len;
    const wz = dirZ / len;
    const speed = Math.max(0, wind);
    // Force grows with the square of wind speed, so a breeze barely moves the crown
    // and a storm streams it downwind.
    const force = Math.min(1.7, (speed * speed) / 340);
    const gust = 0.55 + 0.45 * Math.sin(time * 1.7) * Math.sin(time * 0.37 + 1.2);
    this.now[0] = this.rest[0];
    this.now[1] = this.rest[1];
    this.now[2] = this.rest[2];

    const h = Math.min(dt, 0.033);
    for (let i = 1; i < this.count; i++) {
      const p = this.parents[i];
      if (p < 0) continue;
      const r = this.radius[i];
      const flex = Math.min(2.4, Math.max(0.015, 0.012 / r));
      const stiff = 18 + r * 520;
      const damp = 3.4 + r * 18;
      const freq = 1.15 + this.order[i] * 0.35 + (1 - Math.min(1, r * 8)) * 1.4;
      const osc = Math.sin(time * freq + this.phase[i]) * Math.min(0.16, speed * 0.0045) * flex * gust;
      const lean = Math.min(1.05, force * flex * (0.62 + this.order[i] * 0.1));
      const target = lean + osc;
      const acc = (target - this.bend[i]) * stiff - this.bendVel[i] * damp;
      this.bendVel[i] += acc * h;
      this.bend[i] += this.bendVel[i] * h;
      this.bend[i] = Math.max(-0.25, Math.min(1.15, this.bend[i]));

      const rx = this.rest[i * 3] - this.rest[p * 3];
      const ry = this.rest[i * 3 + 1] - this.rest[p * 3 + 1];
      const rz = this.rest[i * 3 + 2] - this.rest[p * 3 + 2];
      const seg = Math.hypot(rx, ry, rz) || 1e-4;
      const b = this.bend[i];
      const dx = rx + wx * b * seg;
      const dy = ry - Math.abs(b) * (0.12 + Math.min(0.28, speed * 0.006)) * seg;
      const dz = rz + wz * b * seg;
      const bent = Math.hypot(dx, dy, dz) || 1e-4;
      const scale = seg / bent;
      this.now[i * 3] = this.now[p * 3] + dx * scale;
      this.now[i * 3 + 1] = Math.max(0.015, this.now[p * 3 + 1] + dy * scale);
      this.now[i * 3 + 2] = this.now[p * 3 + 2] + dz * scale;
    }
  }
}
