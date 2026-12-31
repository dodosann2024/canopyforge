import * as THREE from "three";
import { Rng, hashSeed } from "../core/rng";

const SIZE = 256;
/** Side of one repeat of the relief in metres. */
export const RELIEF_TILE = 24;
/** Deepest even snow cover in metres. Drifts rise above it. */
export const SNOW_DEPTH = 0.34;

/** Gradient noise that repeats after `px` by `py` cells. */
function tiledNoise(seed: number): (x: number, y: number, px: number, py: number) => number {
  const rng = new Rng(hashSeed(seed, 3301));
  const angle = Float32Array.from({ length: 4096 }, () => rng.range(0, Math.PI * 2));
  const mod = (a: number, n: number): number => ((a % n) + n) % n;
  return (x, y, px, py) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const corner = (cx: number, cy: number): number => {
      const a = angle[(mod(ix + cx, px) * 71 + mod(iy + cy, py) * 1733 + px * 97) % 4096];
      return Math.cos(a) * (fx - cx) + Math.sin(a) * (fy - cy);
    };
    const s = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const t = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const top = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * s;
    const low = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * s;
    return top + (low - top) * t;
  };
}

/** Replace values by their rank, so that a share `s` of the area lies below `s`. */
function rank(values: Float32Array): Float32Array {
  const sorted = values.slice().sort();
  return values.map((v) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < v) lo = mid + 1;
      else hi = mid;
    }
    return lo / (sorted.length - 1);
  });
}

/**
 * Uneven ground as a repeating texture: hollows where water collects (red),
 * fine grain (green), and wind-blown swells of snow (blue), all 0..1.
 */
export function reliefData(seed = 1): Float32Array {
  const noise = tiledNoise(seed);
  const fbm = (u: number, v: number, px: number, py: number, octaves: number, gain: number): number => {
    let sum = 0;
    let amp = 1;
    for (let o = 0; o < octaves; o++) {
      const k = 1 << o;
      sum += amp * noise(u * px * k + o * 5.3, v * py * k + o * 9.1, px * k, py * k);
      amp *= gain;
    }
    return sum;
  };
  const layers = [0, 1, 2].map(() => new Float32Array(SIZE * SIZE));
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const i = y * SIZE + x;
      // Bending the coordinates turns round blobs into bays and tongues.
      const wu = u + 0.05 * noise(u * 7 + 0.4, v * 7 + 3.1, 7, 7);
      const wv = v + 0.05 * noise(u * 7 + 5.2, v * 7 + 1.7, 7, 7);
      layers[0][i] = fbm(wu, wv, 5, 5, 4, 0.42);
      layers[1][i] = fbm(u, v, 19, 19, 3, 0.7);
      layers[2][i] = fbm(wu, wv, 4, 9, 3, 0.36);
    }
  }
  const [hollow, grain, drift] = layers.map(rank);
  const out = new Float32Array(SIZE * SIZE * 4);
  for (let i = 0; i < hollow.length; i++) out.set([hollow[i], grain[i], drift[i], 1], i * 4);
  return out;
}

export function makeRelief(): THREE.DataTexture {
  const half = (from: Float32Array): Uint16Array => Uint16Array.from(from, THREE.DataUtils.toHalfFloat);
  let level = reliefData();
  const levels = [{ data: half(level), width: SIZE, height: SIZE }];
  for (let size = SIZE / 2; size >= 1; size /= 2) {
    const next = new Float32Array(size * size * 4);
    const row = size * 8;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        for (let c = 0; c < 4; c++) {
          const a = y * 2 * row + x * 8 + c;
          next[(y * size + x) * 4 + c] = (level[a] + level[a + 4] + level[a + row] + level[a + row + 4]) / 4;
        }
      }
    }
    levels.push({ data: half(next), width: size, height: size });
    level = next;
  }
  const texture = new THREE.DataTexture(levels[0].data, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mipmaps = levels as unknown as typeof texture.mipmaps;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}
