import * as THREE from "three";
import { Rng } from "../core/rng";
import { SPECIES } from "../core/species";
import type { SpeciesId, SpeciesLook } from "../core/types";

/**
 * Bark drawn in code, for species that the bundled scan does not suit:
 * white birch, ringed cherry and palm trunks. Tiles in both directions.
 */
const SIZE = 512;

type Pattern = NonNullable<SpeciesLook["barkPattern"]>;
type Rgb = [number, number, number];

interface Painted {
  colour: Uint8Array;
  normal: Uint8Array;
  /** Mean linear colour. */
  mean: Rgb;
}

const painted = new Map<Pattern, Painted>();

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Value noise on a grid of `nx` by `ny` cells that wraps around. */
function tiled(seed: number, nx: number, ny: number): (u: number, v: number) => number {
  const rng = new Rng(seed);
  const grid = Float32Array.from({ length: nx * ny }, () => rng.next());
  return (u, v) => {
    const x = u * nx;
    const y = v * ny;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const a = fx * fx * (3 - 2 * fx);
    const b = fy * fy * (3 - 2 * fy);
    const at = (i: number, j: number): number => grid[(((y0 + j) % ny) + ny) % ny * nx + ((((x0 + i) % nx) + nx) % nx)];
    return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
  };
}

/** sRGB colour and height at a place on the bark. */
function pattern(kind: Pattern): (u: number, v: number) => [Rgb, number] {
  const blotch = tiled(3, 5, 7);
  const fine = tiled(5, 61, 83);
  const grain = tiled(7, 150, 190);
  if (kind === "birch") {
    const peel = tiled(11, 4, 42);
    const shade = tiled(13, 3, 9);
    const rng = new Rng(29);
    // Lenticels: short dark dashes across the trunk. Scars: black, pointed at both sides, where limbs were.
    const dashes = Array.from({ length: 120 }, () => ({ u: rng.next(), v: rng.next(), w: 0.02 + rng.next() ** 2 * 0.14, h: 0.0018 + rng.next() * 0.0028, dark: 0.45 + rng.next() * 0.5 }));
    const scars = Array.from({ length: 6 }, () => ({ u: rng.next(), v: rng.next(), w: 0.07 + rng.next() * 0.12, h: 0.012 + rng.next() * 0.03, dark: 1 }));
    return (u, v) => {
      const warp = (blotch(u, v) - 0.5) * 0.02;
      let ink = 0;
      for (const d of dashes) ink = Math.max(ink, mark(d, u, v + warp * 0.4, 1) * d.dark);
      let scar = 0;
      for (const d of scars) scar = Math.max(scar, mark(d, u + (fine(u, v) - 0.5) * 0.04, v + (fine(v, u) - 0.5) * 0.02, 0));
      const sheet = peel(u, v + warp);
      let c = mix([226, 222, 213], [196, 190, 180], shade(u, v) * 0.75 + grain(u, v) * 0.25);
      c = mix(c, [214, 190, 166], smooth(0.72, 0.95, sheet) * 0.45);
      c = mix(c, [64, 56, 50], ink * 0.85);
      c = mix(c, [38, 34, 32], scar);
      return [c, 0.6 + sheet * 0.12 + grain(u, v) * 0.05 - ink * 0.12 - scar * (0.3 - fine(u, v) * 0.35)];
    };
  }
  if (kind === "cherry") {
    const bands = tiled(17, 3, 24);
    const rng = new Rng(31);
    const dashes = Array.from({ length: 95 }, () => ({ u: rng.next(), v: Math.round(rng.next() * 26) / 26 + rng.signed() * 0.006, w: 0.03 + rng.next() ** 2 * 0.2, h: 0.003 + rng.next() * 0.005, dark: 0.5 + rng.next() * 0.5 }));
    return (u, v) => {
      const warp = (blotch(u, v) - 0.5) * 0.03;
      let pore = 0;
      for (const d of dashes) pore = Math.max(pore, mark(d, u, v + warp * 0.5 + (fine(u, v) - 0.5) * 0.004, 1) * d.dark);
      const band = bands(u, v + warp);
      let c = mix([74, 66, 65], [102, 92, 90], band * 0.8 + grain(u, v) * 0.2);
      c = mix(c, [62, 53, 50], smooth(0.55, 0.9, blotch(v, u)) * 0.5);
      c = mix(c, [138, 120, 110], pore * 0.75);
      return [c, 0.45 + band * 0.12 + pore * 0.28 + grain(u, v) * 0.06];
    };
  }
  const fibre = tiled(19, 70, 9);
  const coarse = tiled(23, 24, 5);
  return (u, v) => {
    // Leaf scars: closely spaced rings, each a little uneven.
    const ring = v * 13 + (blotch(u, v) - 0.5) * 0.5 + (coarse(u, v) - 0.5) * 0.25;
    const t = ring - Math.floor(ring);
    const groove = Math.max(smooth(0.16, 0.0, t), smooth(0.9, 1.0, t));
    const thread = fibre(u, v) * 0.6 + grain(u, v) * 0.4;
    let c = mix([150, 136, 116], [112, 98, 82], thread);
    c = mix(c, [176, 164, 144], smooth(0.2, 0.34, t) * smooth(0.62, 0.36, t) * 0.45);
    c = mix(c, [66, 54, 44], groove * 0.8);
    c = mix(c, [92, 78, 62], smooth(0.5, 0.95, blotch(u, v)) * 0.4);
    return [c, 0.55 - groove * 0.5 + t * 0.14 + thread * 0.2];
  };
}

/** A mark around (u, v), 0..1. Blunt ones are dashes, others taper to points. */
function mark(d: { u: number; v: number; w: number; h: number }, u: number, v: number, blunt: number): number {
  const du = Math.abs(u - d.u - Math.round(u - d.u)) / d.w;
  if (du >= 1) return 0;
  const dv = Math.abs(v - d.v - Math.round(v - d.v)) / d.h;
  const reach = blunt ? Math.sqrt(1 - du * du) : (1 - du) ** 1.3;
  return smooth(1.25, 0.6, dv / Math.max(0.05, reach));
}

const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function paint(kind: Pattern): Painted {
  const known = painted.get(kind);
  if (known) return known;
  const at = pattern(kind);
  const colour = new Uint8Array(SIZE * SIZE * 4);
  const normal = new Uint8Array(SIZE * SIZE * 4);
  const height = new Float32Array(SIZE * SIZE);
  const mean: Rgb = [0, 0, 0];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const [c, h] = at(x / SIZE, y / SIZE);
      height[i] = h;
      for (let k = 0; k < 3; k++) {
        // Deep places get less light.
        const v = Math.min(255, Math.max(0, c[k] * (0.8 + Math.min(0.25, h * 0.4))));
        colour[i * 4 + k] = v;
        mean[k] += linear(v / 255) / (SIZE * SIZE);
      }
      colour[i * 4 + 3] = 255;
    }
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const h = (i: number, j: number): number => height[((y + j + SIZE) % SIZE) * SIZE + ((x + i + SIZE) % SIZE)];
      const dx = (h(-1, 0) - h(1, 0)) * 3.2;
      const dy = (h(0, -1) - h(0, 1)) * 3.2;
      const l = Math.hypot(dx, dy, 1);
      normal.set([(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], (y * SIZE + x) * 4);
    }
  }
  const out = { colour, normal, mean };
  painted.set(kind, out);
  return out;
}

/** Bark drawn for a species, or null if it wears the bundled one. */
export function paintBark(species: SpeciesId): { map: THREE.Texture; normalMap: THREE.Texture } | null {
  const kind = SPECIES[species].look.barkPattern;
  if (!kind) return null;
  const { colour, normal } = paint(kind);
  const make = (data: Uint8Array): THREE.DataTexture => {
    const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, SIZE, SIZE, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  const map = make(colour);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap: make(normal) };
}

/** Mean linear colour of a species' own bark, or null for the bundled one. */
export function barkMean(species: SpeciesId): Rgb | null {
  const kind = SPECIES[species].look.barkPattern;
  return kind ? paint(kind).mean : null;
}
