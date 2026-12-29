import type { TreeNode } from "../core/types";

export class WindSim {
  readonly count: number;
  readonly rest: Float32Array;
  readonly now: Float32Array;
  readonly parents: Int32Array;
  readonly radius: Float32Array;
  readonly phase: Float32Array;
  readonly bend: Float32Array;
  readonly bendVel: Float32Array;

  constructor(nodes: TreeNode[]) {
    this.count = nodes.length;
    this.rest = new Float32Array(this.count * 3);
    this.now = new Float32Array(this.count * 3);
    this.parents = new Int32Array(this.count);
    this.radius = new Float32Array(this.count);
    this.phase = new Float32Array(this.count);
    this.bend = new Float32Array(this.count);
    this.bendVel = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const n = nodes[i];
      this.rest[i * 3] = n.x;
      this.rest[i * 3 + 1] = n.y;
      this.rest[i * 3 + 2] = n.z;
      this.now[i * 3] = n.x;
      this.now[i * 3 + 1] = n.y;
      this.now[i * 3 + 2] = n.z;
      this.parents[i] = n.parent;
      this.radius[i] = Math.max(n.radius, 0.003);
      this.phase[i] = (i * 12.9898) % (Math.PI * 2);
    }
  }

  reset(): void {
    this.now.set(this.rest);
    this.bend.fill(0);
    this.bendVel.fill(0);
  }

  step(dt: number, wind: number, time: number, dirX = 1, dirZ = 0.25): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    const wx = dirX / len;
    const wz = dirZ / len;
    this.now[0] = this.rest[0];
    this.now[1] = this.rest[1];
    this.now[2] = this.rest[2];

    for (let i = 1; i < this.count; i++) {
      const p = this.parents[i];
      const r = this.radius[i];
      const flex = Math.min(1.6, Math.max(0.04, 0.018 / r));
      const stiff = 26 + r * 280;
      const osc = Math.sin(time * (1.7 + (i % 5) * 0.17) + this.phase[i]) * Math.min(0.08, wind * 0.0035) * flex;
      const target = Math.min(0.42, wind * 0.0075 * flex) + osc;
      const acc = (target - this.bend[i]) * stiff * 0.22 - this.bendVel[i] * 4.2;
      this.bendVel[i] += acc * dt;
      this.bend[i] += this.bendVel[i] * dt;
      this.bend[i] = Math.max(-0.5, Math.min(0.5, this.bend[i]));

      const rx = this.rest[i * 3] - this.rest[p * 3];
      const ry = this.rest[i * 3 + 1] - this.rest[p * 3 + 1];
      const rz = this.rest[i * 3 + 2] - this.rest[p * 3 + 2];
      const seg = Math.hypot(rx, ry, rz) || 1e-4;
      const b = this.bend[i];
      // Rotate the rest segment downwind and keep its length, then inherit the parent.
      const dx = rx + wx * b * seg;
      const dy = ry - Math.abs(b) * 0.22 * seg;
      const dz = rz + wz * b * seg;
      const bent = Math.hypot(dx, dy, dz) || 1e-4;
      const scale = seg / bent;
      this.now[i * 3] = this.now[p * 3] + dx * scale;
      this.now[i * 3 + 1] = Math.max(0.02, this.now[p * 3 + 1] + dy * scale);
      this.now[i * 3 + 2] = this.now[p * 3 + 2] + dz * scale;
    }
  }
}
