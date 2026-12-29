import { clamp } from "./math";
import type { TreeNode, TreeParams } from "./types";

/**
 * Coarse 3D light volume. Each leafy node deposits shade downward and sideways.
 * Buds sample this volume; a light gradient drives phototropism.
 */
export class ShadeGrid {
  readonly cell: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly originX: number;
  readonly originY: number;
  readonly originZ: number;
  readonly data: Float32Array;

  constructor(extent = 22, height = 28, cell = 0.55) {
    this.cell = cell;
    this.originX = -extent;
    this.originY = 0;
    this.originZ = -extent;
    this.nx = Math.ceil((extent * 2) / cell);
    this.ny = Math.ceil(height / cell);
    this.nz = Math.ceil((extent * 2) / cell);
    this.data = new Float32Array(this.nx * this.ny * this.nz);
  }

  clear(): void {
    this.data.fill(0);
  }

  private index(ix: number, iy: number, iz: number): number {
    return (iy * this.nz + iz) * this.nx + ix;
  }

  private coords(x: number, y: number, z: number): [number, number, number] {
    return [
      (x - this.originX) / this.cell,
      (y - this.originY) / this.cell,
      (z - this.originZ) / this.cell,
    ];
  }

  addShade(x: number, y: number, z: number, radius: number, depth: number, amount: number): void {
    const rCells = Math.max(1, Math.ceil(radius / this.cell));
    const dCells = Math.max(1, Math.ceil(depth / this.cell));
    const [cx, cy, cz] = this.coords(x, y, z);
    const ix0 = Math.floor(cx);
    const iy0 = Math.floor(cy);
    const iz0 = Math.floor(cz);
    for (let dy = 0; dy <= dCells; dy++) {
      const fall = 1 - dy / (dCells + 0.001);
      const rad = rCells * (0.45 + 0.55 * fall);
      const iy = iy0 - dy;
      if (iy < 0 || iy >= this.ny) continue;
      const r2 = rad * rad;
      const ri = Math.ceil(rad);
      for (let dz = -ri; dz <= ri; dz++) {
        const iz = iz0 + dz;
        if (iz < 0 || iz >= this.nz) continue;
        for (let dx = -ri; dx <= ri; dx++) {
          const ix = ix0 + dx;
          if (ix < 0 || ix >= this.nx) continue;
          const d2 = dx * dx + dz * dz;
          if (d2 > r2) continue;
          const w = (1 - d2 / (r2 + 0.001)) * fall;
          this.data[this.index(ix, iy, iz)] += amount * w;
        }
      }
    }
  }

  sample(x: number, y: number, z: number): number {
    const [fx, fy, fz] = this.coords(x, y, z);
    const ix = clamp(Math.floor(fx), 0, this.nx - 1);
    const iy = clamp(Math.floor(fy), 0, this.ny - 1);
    const iz = clamp(Math.floor(fz), 0, this.nz - 1);
    return this.data[this.index(ix, iy, iz)];
  }

  light(x: number, y: number, z: number): number {
    const shade = this.sample(x, y, z);
    const sky = clamp(y / 2.2, 0.15, 1);
    return sky / (1 + shade);
  }

  gradient(x: number, y: number, z: number): { x: number; y: number; z: number } {
    const e = this.cell;
    return {
      x: this.light(x + e, y, z) - this.light(x - e, y, z),
      y: this.light(x, y + e, z) - this.light(x, y - e, z),
      z: this.light(x, y, z + e) - this.light(x, y, z - e),
    };
  }
}

export function fillShade(grid: ShadeGrid, nodes: TreeNode[], params: TreeParams): void {
  grid.clear();
  const radius = 0.18 + params.shadeArea * 0.045;
  const depth = 0.6 + params.shadeAreaDepth * 4.5;
  const reduce = params.shadeAreaReduce;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.alive) continue;
    const ageFade = 1 - reduce * clamp((params.age - n.year) / Math.max(1, params.age), 0, 1);
    const amount = (n.leaf ? 0.55 : 0.18) * ageFade * (0.55 + 0.45 * params.detail);
    grid.addShade(n.x, n.y, n.z, radius * (n.leaf ? 1 : 0.55), depth, amount);
  }
}
