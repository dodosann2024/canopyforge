/**
 * Coarse light volume for the growing crown.
 *
 * Foliage is splatted into a density grid, then one downward sweep spreads it
 * into an ever wider cone of shade. The result is the shadow-propagation idea
 * of Palubicki et al. 2009 ("Self-organizing tree models for image synthesis")
 * with the cost of a single pass over the grid instead of one pyramid per leaf.
 */
export class LightField {
  readonly cell: number;
  readonly nx: number;
  readonly ny: number;
  readonly half: number;
  /** Leaf density per cell. */
  readonly density: Float32Array;
  /** Accumulated shade per cell. */
  readonly shade: Float32Array;
  private readonly rowA: Float32Array;
  private readonly rowB: Float32Array;

  constructor(halfWidth: number, height: number, cell: number) {
    this.cell = cell;
    this.half = halfWidth;
    this.nx = Math.ceil((halfWidth * 2) / cell) + 2;
    this.ny = Math.ceil(height / cell) + 2;
    this.density = new Float32Array(this.nx * this.nx * this.ny);
    this.shade = new Float32Array(this.density.length);
    this.rowA = new Float32Array(this.nx * this.nx);
    this.rowB = new Float32Array(this.nx * this.nx);
  }

  clear(): void {
    this.density.fill(0);
  }

  add(x: number, y: number, z: number, amount: number): void {
    this.splat(this.density, x, y, z, amount);
  }

  /**
   * Sweep shade from the top down.
   * @param keep share of shade that survives one cell of descent
   * @param spread 0 = straight down, 1 = widest cone
   */
  sweep(keep: number, spread: number): void {
    const { nx, ny, rowA, rowB, density, shade } = this;
    const layer = nx * nx;
    const side = spread / 3;
    const mid = 1 - 2 * side;
    rowA.fill(0);
    for (let y = ny - 1; y >= 0; y--) {
      const base = y * layer;
      // Shade in a cell comes from the layers above it plus half its own leaves.
      for (let i = 0; i < layer; i++) shade[base + i] = rowA[i] + density[base + i] * 0.5;
      for (let i = 0; i < layer; i++) rowA[i] = (rowA[i] + density[base + i]) * keep;
      for (let z = 0; z < nx; z++) {
        const r = z * nx;
        for (let x = 1; x < nx - 1; x++) rowB[r + x] = rowA[r + x] * mid + (rowA[r + x - 1] + rowA[r + x + 1]) * side;
      }
      for (let z = 1; z < nx - 1; z++) {
        const r = z * nx;
        for (let x = 0; x < nx; x++) rowA[r + x] = rowB[r + x] * mid + (rowB[r + x - nx] + rowB[r + x + nx]) * side;
      }
    }
  }

  shadeAt(x: number, y: number, z: number): number {
    return this.sample(this.shade, x, y, z);
  }

  densityAt(x: number, y: number, z: number): number {
    return this.sample(this.density, x, y, z);
  }

  private splat(data: Float32Array, x: number, y: number, z: number, amount: number): void {
    const { cell, half, nx, ny } = this;
    const gx = (x + half) / cell;
    const gy = y / cell;
    const gz = (z + half) / cell;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const iz = Math.floor(gz);
    if (ix < 0 || iy < 0 || iz < 0 || ix >= nx - 1 || iy >= ny - 1 || iz >= nx - 1) return;
    const fx = gx - ix;
    const fy = gy - iy;
    const fz = gz - iz;
    for (let c = 0; c < 8; c++) {
      const cx = c & 1;
      const cy = (c >> 1) & 1;
      const cz = c >> 2;
      const w = (cx ? fx : 1 - fx) * (cy ? fy : 1 - fy) * (cz ? fz : 1 - fz);
      data[((iy + cy) * nx + iz + cz) * nx + ix + cx] += amount * w;
    }
  }

  private sample(data: Float32Array, x: number, y: number, z: number): number {
    const { cell, half, nx, ny } = this;
    const gx = (x + half) / cell;
    const gy = Math.max(0, y / cell);
    const gz = (z + half) / cell;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const iz = Math.floor(gz);
    if (ix < 0 || iz < 0 || ix >= nx - 1 || iy >= ny - 1 || iz >= nx - 1) return 0;
    const fx = gx - ix;
    const fy = gy - iy;
    const fz = gz - iz;
    const i = (iy * nx + iz) * nx + ix;
    const up = nx * nx;
    const a = data[i] * (1 - fx) + data[i + 1] * fx;
    const b = data[i + nx] * (1 - fx) + data[i + nx + 1] * fx;
    const c = data[i + up] * (1 - fx) + data[i + up + 1] * fx;
    const d = data[i + up + nx] * (1 - fx) + data[i + up + nx + 1] * fx;
    return (a * (1 - fz) + b * fz) * (1 - fy) + (c * (1 - fz) + d * fz) * fy;
  }
}
