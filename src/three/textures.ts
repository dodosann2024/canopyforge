import * as THREE from "three";
import { SPECIES } from "../core/species";
import type { SpeciesId } from "../core/types";
import { paintBark } from "./bark";
import barkColorUrl from "../assets/bark_color.webp";
import barkNormalUrl from "../assets/bark_normal.webp";
import { PETIOLE } from "./foliage";

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  // Workers have no document, and a canvas there draws the same.
  const c = typeof document === "undefined" ? (new OffscreenCanvas(size, size) as unknown as HTMLCanvasElement) : document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2d context unavailable");
  return [c, ctx];
}

function hash(x: number, y: number, s: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise2(x: number, y: number, s: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, s);
  const b = hash(x0 + 1, y0, s);
  const c = hash(x0, y0 + 1, s);
  const d = hash(x0 + 1, y0 + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, s: number): number {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < 5; i++) {
    v += noise2(x * f, y * f, s + i * 19) * a;
    a *= 0.5;
    f *= 2;
  }
  return v;
}

/** Textures for the bark material. Any map can be replaced or left out. */
export interface BarkTextures {
  /** Colour texture. It should tile in both directions. */
  map: THREE.Texture;
  /** Normal map that matches it. */
  normalMap?: THREE.Texture;
  /** Resolves once the images are usable. */
  ready?: Promise<void>;
}

/** Bark for a species: drawn in code where it has its own pattern, otherwise the bundled scan. */
export function speciesBark(species: SpeciesId): BarkTextures {
  return paintBark(species) ?? loadBarkTextures();
}

/** Addresses of the bundled bark scan. */
export const BARK_SCAN = { map: barkColorUrl, normalMap: barkNormalUrl };

/**
 * Default bark: "Bark Willow 02" by Charlotte Baglioni, Poly Haven, CC0.
 * Colour has ambient occlusion baked in. Loads asynchronously.
 */
export function loadBarkTextures(): BarkTextures {
  const loader = new THREE.TextureLoader();
  const pending: Promise<void>[] = [];
  const load = (url: string): THREE.Texture => {
    let done = (): void => {};
    pending.push(new Promise((resolve) => (done = resolve)));
    const t = loader.load(url, () => done(), undefined, () => done());
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const map = load(barkColorUrl);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = load(barkNormalUrl);
  return { map, normalMap, ready: Promise.all(pending).then(() => {}) };
}

type Point = [number, number];

/** Right half of the leaf outline from stalk to tip, x 0..0.5, y 0..1 along the blade. */
function outline(species: SpeciesId): Point[] {
  switch (SPECIES[species].look.shape ?? species) {
    case "maple":
      // Five deep lobes that end in points.
      return [[0, 0.1], [0.1, 0.05], [0.28, 0.05], [0.23, 0.13], [0.37, 0.18], [0.25, 0.25], [0.3, 0.34], [0.41, 0.4], [0.5, 0.57], [0.4, 0.55], [0.37, 0.64], [0.28, 0.56], [0.14, 0.49], [0.16, 0.64], [0.25, 0.73], [0.16, 0.76], [0.12, 0.87], [0.06, 0.9], [0, 1]];
    case "ovate": {
      const half: Point[] = [[0, 0]];
      for (let i = 1; i < 16; i++) {
        const t = i / 16;
        const x = 0.5 * Math.sin(Math.PI * t ** 0.82) ** 0.85 * (t > 0.8 ? 1 - (t - 0.8) * 1.6 : 1);
        half.push([x, t], [x * 0.93, t + 0.02]);
      }
      return [...half, [0, 1]];
    }
    case "round":
      return [[0, 0], [0.2, 0.05], [0.38, 0.2], [0.48, 0.42], [0.47, 0.64], [0.36, 0.86], [0.18, 0.97], [0, 0.98]];
    case "lance":
      return [[0, 0], [0.24, 0.08], [0.42, 0.24], [0.46, 0.42], [0.36, 0.66], [0.17, 0.88], [0, 1]];
    case "leaflet":
      return [[0, 0], [0.3, 0.03], [0.44, 0.14], [0.47, 0.4], [0.38, 0.7], [0.2, 0.9], [0, 1]];
    case "triangle":
      return [[0, 0.02], [0.2, 0.0], [0.36, 0.08], [0.48, 0.24], [0.41, 0.3], [0.42, 0.38], [0.33, 0.45], [0.33, 0.52], [0.24, 0.6], [0.22, 0.68], [0.13, 0.78], [0.08, 0.9], [0, 1]];
    case "oak":
      return [[0, 0], [0.09, 0.1], [0.2, 0.2], [0.15, 0.29], [0.33, 0.4], [0.22, 0.48], [0.42, 0.6], [0.27, 0.68], [0.36, 0.82], [0.2, 0.86], [0.13, 0.98], [0, 1]];
    case "birch":
      return [[0, 0], [0.2, 0.03], [0.4, 0.2], [0.42, 0.33], [0.3, 0.55], [0.15, 0.78], [0, 1]];
    case "willow":
      return [[0, 0], [0.12, 0.12], [0.2, 0.35], [0.18, 0.6], [0.09, 0.85], [0, 1]];
    default:
      // Five broad lobes, pointed but with round bays between them, and a few coarse teeth.
      return [[0, 0.07], [0.06, 0.02], [0.14, 0], [0.24, 0.03], [0.32, 0.09], [0.45, 0.14], [0.41, 0.2], [0.36, 0.26], [0.325, 0.32], [0.34, 0.37], [0.42, 0.42], [0.5, 0.52], [0.45, 0.55], [0.42, 0.62], [0.35, 0.61], [0.28, 0.6], [0.235, 0.61], [0.225, 0.65], [0.235, 0.72], [0.19, 0.78], [0.15, 0.86], [0.08, 0.92], [0, 1]];
  }
}

/** One needle from a place on the twig to its tip, in pixels. */
interface Needle {
  y: number;
  x: number;
  tip: number;
  wide: number;
}

/** Spruce: a short twig with needles all along it, pointing forward. */
function sprig(size: number): Needle[] {
  const count = 92;
  return Array.from({ length: count }, (_, i) => {
    const t = (i + hash(i, 1, 3)) / count;
    const y = size - 6 - t * (size - 44);
    const across = (i % 2 ? 1 : -1) * size * (0.26 + 0.22 * hash(i, 2, 9)) * (1 - Math.max(0, t - 0.82) * 3.2);
    // The picture is squeezed sideways on the tree, so needles lie flatter here than they look there.
    return { y, x: size / 2 + across, tip: y - 10 - 16 * hash(i, 5, 7) - 22 * t ** 8, wide: 1.5 };
  });
}

/** Pine: long needles that spread from the end of a shoot like a brush. */
function tuft(size: number): Needle[] {
  const count = 40;
  return Array.from({ length: count }, (_, i) => {
    const t = (i + hash(i, 1, 3)) / count;
    const y = size - 10 - t * size * 0.44;
    const angle = (i % 2 ? 1 : -1) * (1.2 - 1.05 * t) * (0.5 + 0.6 * hash(i, 2, 9));
    const long = size * (0.43 + 0.1 * hash(i, 5, 7));
    return { y, x: size / 2 + Math.sin(angle) * long * 1.05, tip: Math.max(5, y - Math.cos(angle) * long), wide: 1.7 };
  });
}

/** Outline of a needle that bends forward and ends in a point. */
function strand(ctx: CanvasRenderingContext2D, { y, x, tip, wide }: Needle): void {
  const middle = ctx.canvas.width / 2;
  const [cx, cy] = [middle + (x - middle) * 0.55, y + (tip - y) * 0.4];
  ctx.moveTo(middle, y + wide);
  ctx.quadraticCurveTo(cx, cy + wide, x, tip);
  ctx.quadraticCurveTo(cx, cy - wide, middle, y - wide);
}

/**
 * Leaf sprite: neutral detail in RGB (tinted by the material), shape in alpha.
 * The petiole fills the bottom of the sprite, so a leaf is visibly joined to its shoot.
 */
export function makeLeafTexture(species: SpeciesId): THREE.DataTexture {
  const size = 256;
  const [, ctx] = canvas(size);
  const { look } = SPECIES[species];
  const { needle, shape: shape_ } = look;
  const foot = size * PETIOLE;
  const blade = size - foot - 4;
  const X = (x: number): number => size * 0.5 + x * (size - 6);
  const Y = (y: number): number => size - foot - y * blade;

  const needles = needle ? (shape_ === "tuft" ? tuft(size) : sprig(size)) : [];

  const shape = (): void => {
    ctx.beginPath();
    if (needle) {
      ctx.moveTo(size / 2 - 3, size);
      ctx.lineTo(size / 2 + 3, size);
      ctx.lineTo(size / 2, needles[needles.length - 1].y);
      for (const n of needles) strand(ctx, n);
      return;
    }
    const half = outline(species);
    const full = [...half.map(([x, y]): Point => [X(x), Y(y)]), ...half.slice(1, -1).reverse().map(([x, y]): Point => [X(-x), Y(y)])];
    ctx.moveTo(...full[0]);
    for (let i = 1; i < full.length; i++) ctx.lineTo(...full[i]);
    ctx.closePath();
  };

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  ctx.lineJoin = "round";
  shape();
  ctx.fill();
  ctx.lineWidth = needle ? 0.8 : 5;
  ctx.stroke();
  ctx.lineWidth = needle ? 6 : 9;
  ctx.beginPath();
  ctx.moveTo(size / 2, size);
  ctx.lineTo(size / 2, size - foot - 6);
  ctx.stroke();
  const mask = ctx.getImageData(0, 0, size, size).data;

  // Colour detail: soft mottling, darker between veins, pale veins.
  ctx.fillStyle = "rgb(196,196,196)";
  ctx.fillRect(0, 0, size, size);
  if (!needle) {
    const vein = (x0: number, y0: number, x1: number, y1: number, w: number, alpha: number): void => {
      ctx.strokeStyle = `rgba(255,255,236,${alpha})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(X(x0), Y(y0));
      ctx.quadraticCurveTo(X((x0 + x1) / 2), Y((y0 + y1) / 2 - 0.02), X(x1), Y(y1));
      ctx.stroke();
    };
    const lobes: Point[] = species === "sycamore" ? [[0.43, 0.17], [0.46, 0.5]] : shape_ === "maple" ? [[0.3, 0.14], [0.45, 0.52]] : [];
    const narrow = shape_ === "lance" || shape_ === "leaflet";
    vein(0, -0.2, 0, 0.98, 5, 0.75);
    for (const sx of [-1, 1]) {
      for (const [x, y] of lobes) {
        vein(0, 0.06, x * sx, y, 3.5, 0.6);
        for (const t of [0.4, 0.6, 0.8]) {
          vein(x * sx * t, 0.06 + (y - 0.06) * t, x * sx * (t + 0.12), 0.06 + (y - 0.06) * t + 0.13, 1.6, 0.35);
          vein(x * sx * t, 0.06 + (y - 0.06) * t, x * sx * (t + 0.2), 0.06 + (y - 0.06) * t - 0.06, 1.6, 0.35);
        }
      }
      for (let i = 0; i < (narrow ? 0 : 7); i++) vein(0, 0.2 + i * 0.1, 0.3 * sx, 0.34 + i * 0.1, 1.8, 0.4);
    }
  }
  // Single needles are only told apart by their shade. The gaps between them show the twig in the dark.
  if (needle) {
    ctx.fillStyle = "rgb(128,124,110)";
    ctx.fillRect(0, 0, size, size);
    for (const n of needles) {
      const g = Math.round(158 + 94 * hash(n.x, n.y, 21));
      ctx.fillStyle = `rgb(${g},${g},${Math.round(g * 0.97)})`;
      ctx.beginPath();
      strand(ctx, { ...n, wide: n.wide + 0.5 });
      ctx.fill();
    }
  }
  const detail = ctx.getImageData(0, 0, size, size).data;

  const base = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = ((size - 1 - y) * size + x) * 4;
      const to = (y * size + x) * 4;
      const m = 0.86 + 0.28 * fbm(x / 26, y / 26, 5);
      base[to] = Math.min(255, detail[from] * m);
      base[to + 1] = Math.min(255, detail[from + 1] * m);
      base[to + 2] = Math.min(255, detail[from + 2] * m);
      base[to + 3] = mask[from];
    }
  }
  // Thin and small leaves fade into the sky before large ones do, so they gain some area in the distance.
  return shape_ ? cutout(base, size, needle ? 0.9 : 0.55) : cutout(base, size, 0, 1.2, look.tinyArea);
}

/** Cluster of cherry flowers, in full colour. The stalks come from the bottom middle, like a leaf's. */
export function makeBlossomTexture(): THREE.DataTexture {
  const size = 256;
  const [, ctx] = canvas(size);
  ctx.clearRect(0, 0, size, size);
  const flowers: [number, number, number, number][] = [[72, 84, 56, 0.2], [182, 74, 58, 0.9], [66, 176, 52, 1.5], [190, 170, 54, 0.5], [128, 126, 62, 1.1]];
  ctx.strokeStyle = "rgb(120,140,70)";
  ctx.lineWidth = 7;
  for (const [x, y] of flowers) {
    ctx.beginPath();
    ctx.moveTo(size / 2, size);
    ctx.quadraticCurveTo(size / 2, (y + size) / 2, x, y);
    ctx.stroke();
  }
  for (const [x, y, r, turn] of flowers) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    for (let k = 0; k < 5; k++) {
      ctx.rotate((Math.PI * 2) / 5);
      const fill = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
      fill.addColorStop(0, "rgb(206,104,166)");
      fill.addColorStop(0.3, "rgb(236,178,216)");
      fill.addColorStop(0.75, "rgb(251,220,235)");
      fill.addColorStop(1, "rgb(255,238,246)");
      ctx.fillStyle = fill;
      petal(ctx, r);
      ctx.fill();
      ctx.strokeStyle = "rgba(206,120,150,0.5)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = "rgb(222,180,84)";
    for (let k = 0; k < 9; k++) {
      ctx.beginPath();
      ctx.arc(Math.cos(k * 0.7) * r * (0.2 + (k % 3) * 0.06), Math.sin(k * 0.7) * r * (0.2 + (k % 3) * 0.06), 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  return fromCanvas(ctx, size, [246, 200, 222]);
}

/** One loose petal, white, for falling and lying ones. */
export function makePetalTexture(): THREE.DataTexture {
  const size = 64;
  const [, ctx] = canvas(size);
  ctx.clearRect(0, 0, size, size);
  ctx.translate(size / 2, size - 3);
  ctx.fillStyle = "#fff";
  petal(ctx, size - 6);
  ctx.fill();
  return fromCanvas(ctx, size, [255, 255, 255]);
}

/** A petal of length `r` that points up from the origin, with a notch at its tip. */
function petal(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-r * 0.3, -r * 0.2, -r * 0.5, -r * 0.8, -r * 0.14, -r);
  ctx.lineTo(0, -r * 0.87);
  ctx.lineTo(r * 0.14, -r);
  ctx.bezierCurveTo(r * 0.5, -r * 0.8, r * 0.3, -r * 0.2, 0, 0);
  ctx.closePath();
}

/** @param around colour behind the cut-out, so that no dark rim bleeds in when it is filtered */
function fromCanvas(ctx: CanvasRenderingContext2D, size: number, around: number[]): THREE.DataTexture {
  const from = ctx.getImageData(0, 0, size, size).data;
  const base = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const a = ((size - 1 - y) * size + x) * 4;
      const b = (y * size + x) * 4;
      const t = from[a + 3] / 255;
      for (let c = 0; c < 3; c++) base[b + c] = around[c] + (from[a + c] - around[c]) * t;
      base[b + 3] = from[a + 3];
    }
  }
  return cutout(base, size);
}

function cutout(base: Uint8Array<ArrayBuffer>, size: number, gain = 0, tiny = 0, drawn = 0): THREE.DataTexture {
  const texture = new THREE.DataTexture(base, size, size, THREE.RGBAFormat);
  texture.mipmaps = coverageMips(base, size, 0.5, gain, tiny, drawn);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Mip chain that keeps the share of texels passing the alpha test.
 * Plain averaging shrinks cut-out leaves with distance until the crown goes thin.
 * @param gain extra area in the smallest levels, as a share
 * @param tiny end at 2 × 2 texels that hold this many times the area of the leaf, for leaves of less than about 4 pixels.
 * Their strongest texels would otherwise be rounded to just below the threshold, and the leaves would vanish.
 * A single texel can only show all of the leaf's square or nothing, so that level is left out.
 * @param drawn the same as the area that passes the alpha test between the texels, for thin crowns
 */
function coverageMips(base: Uint8Array, size: number, threshold: number, gain = 0, tiny = 0, drawn = 0): { data: Uint8Array; width: number; height: number }[] {
  const cut = threshold * 255;
  const covered = (d: Uint8Array | Float32Array, scale: number): number => {
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] * scale > cut) n++;
    return n / (d.length / 4);
  };
  const target = covered(base, 1);
  const chain = [{ data: base, width: size, height: size }];
  let from = Float32Array.from(base);
  for (let s = size >> 1; s >= 1; s >>= 1) {
    const next = new Float32Array(s * s * 4);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        for (let c = 0; c < 4; c++) {
          const a = (y * 2 * s * 2 + x * 2) * 4 + c;
          const b = a + s * 2 * 4;
          next[(y * s + x) * 4 + c] = (from[a] + from[a + 4] + from[b] + from[b + 4]) / 4;
        }
      }
    }
    let lo = 0.5;
    let hi = gain > 0 ? 9 : 4;
    const wanted = Math.min(0.96, target * (1 + gain * Math.min(1, Math.max(0, (4.4 - Math.log2(s)) / 2.4))));
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (covered(next, mid) < (gain > 0 ? wanted : target)) lo = mid;
      else hi = mid;
    }
    const data = new Uint8Array(next.length);
    for (let i = 0; i < next.length; i++) data[i] = Math.min(255, i % 4 === 3 ? next[i] * hi : next[i]);
    chain.push({ data, width: s, height: s });
    if (tiny && s === 2) {
      if (drawn > 0) drawArea(data, next, target * drawn);
      else holdArea(data, next, target * tiny);
      break;
    }
    from = next;
  }
  return chain;
}

/** Scale alpha until its mean is `area`, with edges steep enough that rounding in the filter does not matter. */
function holdArea(to: Uint8Array, from: Float32Array, area: number): void {
  const alpha = (i: number, scale: number): number => Math.min(255, Math.max(0, 128 + (from[i] * scale - 128) * 4));
  let lo = 0.5;
  let hi = 9;
  for (let k = 0; k < 16; k++) {
    const mid = (lo + hi) / 2;
    let sum = 0;
    for (let i = 3; i < from.length; i += 4) sum += alpha(i, mid);
    if (sum < area * 255 * (from.length / 4)) lo = mid;
    else hi = mid;
  }
  for (let i = 3; i < to.length; i += 4) to[i] = alpha(i, hi);
}

/**
 * Scale the alpha of 2 × 2 texels until `area` of the square between them passes the alpha test.
 * A leaf is as strong on the left as on the right, so a narrow one would show over the full width or not at all.
 * With one side weaker, it can be any size.
 */
function drawArea(to: Uint8Array, from: Float32Array, area: number): void {
  const N = 32;
  const fill = (scale: number): void => {
    for (let k = 0; k < 4; k++) to[k * 4 + 3] = Math.min(255, Math.max(0, 128 + (from[k * 4 + 3] * scale * (k % 2 ? 0.8 : 1) - 128) * 2));
  };
  const drawn = (): number => {
    let n = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const u = Math.min(1, Math.max(0, ((x + 0.5) / N) * 2 - 0.5));
        const v = Math.min(1, Math.max(0, ((y + 0.5) / N) * 2 - 0.5));
        if ((to[3] * (1 - u) + to[7] * u) * (1 - v) + (to[11] * (1 - u) + to[15] * u) * v > 127.5) n++;
      }
    }
    return n / (N * N);
  };
  let lo = 0.5;
  let hi = 9;
  for (let k = 0; k < 16; k++) {
    const mid = (lo + hi) / 2;
    fill(mid);
    if (drawn() < area) lo = mid;
    else hi = mid;
  }
  fill(hi);
}

/** Near-white soil mottling, meant to be tinted by the material colour. */
export function makeGroundTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const g = Math.round(206 + fbm(x / 42, y / 42, 3) * 34 + fbm(x / 9, y / 9, 11) * 14);
      img.data.set([g, g, g, 255], (y * size + x) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Silhouette of a person, to show scale. Draw it on a plane of 0.85 × 1.7 m. */
export function makeHumanTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = "rgba(78,78,78,0.96)";
  ctx.beginPath();
  ctx.arc(64, 34, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(46, 54);
  ctx.lineTo(82, 54);
  ctx.lineTo(78, 128);
  ctx.lineTo(50, 128);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(34, 60, 12, 58);
  ctx.fillRect(82, 60, 12, 58);
  ctx.fillRect(50, 126, 12, 96);
  ctx.fillRect(66, 126, 12, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
