import * as THREE from "three";
import { Rng, hashSeed } from "../core/rng";
import { SPECIES } from "../core/species";
import type { SpeciesId, SpeciesLook } from "../core/types";
import { CARD_COVER, cardSpan } from "./forestParts";
import { makeLeafTexture } from "./textures";

/** Different twigs along each side of the card texture. */
export const CARD_TILES = 2;

/** Values below this in the blue channel are twigs. Leaves go from the rim up to 255 along the midrib. */
const LEAF_FLOOR = 90;

interface Picture {
  data: Uint8Array;
  size: number;
}

/**
 * Leafy twigs for the cards of one species, made of the same
 * leaves as the detailed tree. Red is the detail of the leaf, green a random number per
 * leaf, blue tells leaf from twig, alpha is the shape. Colour comes from the
 * material, so one picture serves the whole year.
 */
export function makeCardTexture(species: SpeciesId, size: number): THREE.DataTexture {
  const { look } = SPECIES[species];
  const source = makeLeafTexture(species);
  const leaf = source.mipmaps![2] as unknown as { data: Uint8Array; width: number };
  const picture: Picture = { data: new Uint8Array(size * size * 4), size };
  const tile = size / CARD_TILES;
  for (let k = 0; k < CARD_TILES * CARD_TILES; k++) {
    (look.spray?.paired ? drawFrond : drawTwig)(picture, [(k % CARD_TILES) * tile, Math.floor(k / CARD_TILES) * tile], tile, look, new Rng(hashSeed(k + 1, 4231)), leaf);
  }
  source.dispose();
  const texture = new THREE.DataTexture(picture.data, size, size, THREE.RGBAFormat);
  texture.userData = { detail: meanDetail(picture.data) };
  fillGaps(picture.data);
  texture.mipmaps = solidMips(picture.data, size, tile) as unknown as THREE.DataTexture["mipmaps"];
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  return texture;
}

/** A piece of a palm frond. It runs from edge to edge, so that pieces join up. */
function drawFrond(to: Picture, [left, bottom]: [number, number], tile: number, look: SpeciesLook, rng: Rng, leaf: { data: Uint8Array; width: number }): void {
  const scale = tile / cardSpan(look);
  const step = 0.042 * scale;
  for (let y = -look.leafSize * 0.7 * scale; y < tile; y += step) {
    for (const side of [-1, 1]) {
      const angle = side * rng.range(0.85, 1.05);
      const long = look.leafSize * scale * rng.range(0.94, 1.02);
      const half = (look.leafSize / look.leafAspect) * scale * 0.62;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const corner = (u: number, v: number): [number, number] => {
        const [a, b] = [(u - 0.5) * 2 * half, v * long];
        return [tile / 2 + a * c + b * s, y - a * s + b * c];
      };
      const own = 8 + rng.int(240);
      const shade = 0.86 + rng.signed() * 0.14;
      const [p0, p1, p2, p3] = [corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)];
      // Leaflets that leave the tile carry on in the next card, so they are cut off at the edge.
      const edges: [number, number] = [bottom, bottom + tile];
      const place = (...p: [number, number][]): [number, number][] => p.map(([x, h]) => [left + x, bottom + h]);
      triangle(to, place(p0, p1, p2), [[0, 0], [1, 0], [0, 1]], leaf, own, shade, edges);
      triangle(to, place(p2, p1, p3), [[0, 1], [1, 0], [1, 1]], leaf, own, shade, edges);
    }
  }
  stroke(to, [left, bottom], tile, [tile / 2, 0, tile / 2, tile], 0.011 * scale, 0.011 * scale, true);
}

/** One twig that rises from the bottom of a tile and branches, with single leaves all over it. */
function drawTwig(to: Picture, [left, bottom]: [number, number], tile: number, look: SpeciesLook, rng: Rng, leaf: { data: Uint8Array; width: number }): void {
  const span = cardSpan(look);
  const scale = tile / span;
  const line = (x0: number, y0: number, x1: number, y1: number, r0: number, r1: number): void => stroke(to, [left, bottom], tile, [x0, y0, x1, y1].map((v) => v * scale), Math.max(0.7, r0 * scale), Math.max(0.5, r1 * scale));
  const bend = rng.signed() * 0.12;
  const stem = (t: number): [number, number] => [span * (0.5 + bend * t * t), span * 0.8 * t];
  for (let i = 0; i < 8; i++) line(...stem(i / 8), ...stem((i + 1) / 8), 0.0055 * (1 - i * 0.09), 0.0055 * (1 - (i + 1) * 0.09));
  /** Points along the side twigs, and the way each twig runs there. */
  const seats: { x: number; y: number; angle: number }[] = [];
  const twigs = 10;
  // Hanging shoots and conifer sprays stay close to their stem.
  const slim = look.spray ? Math.min(1, 0.45 + look.spray.swing * 1.1) : 1;
  for (let i = 0; i < twigs; i++) {
    const t = 0.1 + (i / twigs) * 0.86;
    const [x, y] = stem(t);
    const angle = (i % 2 ? 1 : -1) * rng.range(0.55, 1.2) * slim;
    const length = span * slim * rng.range(0.26, 0.42) * (1.15 - t * 0.55);
    line(x, y, x + Math.sin(angle) * length, y + Math.cos(angle) * length, 0.0032, 0.0015);
    for (let k = 1; k <= 6; k++) seats.push({ x: x + (Math.sin(angle) * length * k) / 6, y: y + (Math.cos(angle) * length * k) / 6, angle });
  }
  for (let k = 5; k <= 10; k++) seats.push({ x: stem(k / 10)[0], y: stem(k / 10)[1], angle: bend });

  const covered = (): number => {
    let n = 0;
    for (let y = 0; y < tile; y++) for (let x = 0; x < tile; x++) if (to.data[((bottom + y) * to.size + left + x) * 4 + 3] > 127) n++;
    return n / (tile * tile);
  };
  const placed: [number, number][] = [];
  // Later leaves lie on top and are a little brighter.
  for (let tries = 0; tries < 900; tries++) {
    if (tries % 8 === 0 && covered() > CARD_COVER) return;
    const seat = seats[rng.int(seats.length)];
    const angle = seat.angle + rng.signed() * (look.needle ? 0.7 : 1.35 * slim);
    const length = look.leafSize * rng.range(0.78, 1.15);
    // Seen at an angle, a leaf looks shorter or narrower.
    const half = ((length / look.leafAspect) * rng.range(0.55, 1)) / 2;
    const tall = length * rng.range(0.7, 1);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const middle: [number, number] = [seat.x + s * tall * 0.6, seat.y + c * tall * 0.6];
    // Leaves share the light, so they hardly ever lie on top of each other.
    const room = look.leafSize * (tries < 500 ? 0.62 : 0.4) * Math.min(1, 1.6 / look.leafAspect);
    if (placed.some(([x, y]) => Math.hypot(x - middle[0], y - middle[1]) < room)) continue;
    const corner = (u: number, v: number): [number, number] => {
      const [x, y] = [(u - 0.5) * 2 * half, v * tall];
      return [(seat.x + x * c + y * s) * scale, (seat.y - x * s + y * c) * scale];
    };
    const corners = [corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1)];
    // A leaf that the edge of the tile would cut off is left out, so no card has a straight side.
    if (corners.some((p) => p.some((v) => v < 2 || v > tile - 2))) continue;
    placed.push(middle);
    const own = 8 + rng.int(240);
    const shade = 0.72 + 0.28 * Math.min(1, placed.length / 45) + rng.signed() * 0.1;
    const at = corners.map(([x, y]): [number, number] => [left + x, bottom + y]);
    triangle(to, [at[0], at[1], at[2]], [[0, 0], [1, 0], [0, 1]], leaf, own, shade);
    triangle(to, [at[2], at[1], at[3]], [[0, 1], [1, 0], [1, 1]], leaf, own, shade);
  }
}

function stroke(to: Picture, [left, bottom]: [number, number], tile: number, [x0, y0, x1, y1]: number[], r0: number, r1: number, through = false): void {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5) + 1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = r0 + (r1 - r0) * t;
    const [cx, cy] = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (x < 1 || y < 0 || x >= tile - 1 || y >= tile - (through ? 0 : 1) || Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r + 0.4) continue;
        to.data.set([150, 128, 0, 255], ((bottom + y) * to.size + left + x) * 4);
      }
    }
  }
}

function triangle(to: Picture, p: [number, number][], uv: [number, number][], leaf: { data: Uint8Array; width: number }, own: number, shade: number, [low, high]: [number, number] = [-Infinity, Infinity]): void {
  const [a, b, c] = p;
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (Math.abs(area) < 0.5) return;
  const w = leaf.width;
  const [x0, x1] = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0])];
  const [y0, y1] = [Math.min(a[1], b[1], c[1]), Math.max(a[1], b[1], c[1])];
  for (let y = Math.max(low, Math.floor(y0)); y <= y1 && y < high; y++) {
    for (let x = Math.floor(x0); x <= x1; x++) {
      const [px, py] = [x + 0.5, y + 0.5];
      const k1 = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area;
      const k2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area;
      if (k1 < 0 || k2 < 0 || k1 + k2 > 1) continue;
      const u = uv[0][0] + (uv[1][0] - uv[0][0]) * k1 + (uv[2][0] - uv[0][0]) * k2;
      const v = uv[0][1] + (uv[1][1] - uv[0][1]) * k1 + (uv[2][1] - uv[0][1]) * k2;
      const from = (Math.min(w - 1, Math.floor(v * w)) * w + Math.min(w - 1, Math.floor(u * w))) * 4;
      if (leaf.data[from + 3] < 128) continue;
      const detail = ((leaf.data[from + 1] / 255) ** 2.2) * 255 * shade;
      const rim = Math.min(1, Math.hypot((u - 0.5) * 2, (v - 0.55) * 1.7));
      to.data.set([detail, own, LEAF_FLOOR + (255 - LEAF_FLOOR) * (1 - rim), 255], (y * to.size + x) * 4);
    }
  }
}

/** Mean detail of the leaves, for whatever draws them too small to see it. */
function meanDetail(data: Uint8Array): number {
  let [sum, n] = [0, 0];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128 || data[i + 2] < LEAF_FLOOR) continue;
    sum += data[i] / 255;
    n++;
  }
  return sum / Math.max(1, n);
}

/** Give empty texels the mean of the picture, so that filtering does not darken the edges of leaves. */
function fillGaps(data: Uint8Array): void {
  const sum = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3]) for (let c = 0; c < 4; c++) sum[c] += c === 3 ? 1 : data[i + c];
  const mean = sum.map((v) => v / Math.max(1, sum[3]));
  for (let i = 0; i < data.length; i += 4) if (!data[i + 3]) data.set([mean[0], 128, Math.max(LEAF_FLOOR, mean[2])], i);
}

/** Mip chain that weighs colour by coverage and keeps the share of texels that pass the alpha test. */
function solidMips(base: Uint8Array, size: number, tile: number): { data: Uint8Array; width: number; height: number }[] {
  const share = (d: ArrayLike<number>, gain: number): number => {
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] * gain > 127.5) n++;
    return n / (d.length / 4);
  };
  const goal = share(base, 1);
  const chain = [{ data: base, width: size, height: size }];
  let from: Float32Array = Float32Array.from(base);
  for (let s = size >> 1; s >= 1; s >>= 1) {
    const next = new Float32Array(s * s * 4);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const to = (y * s + x) * 4;
        let sum = 0;
        for (let k = 0; k < 4; k++) {
          const at = ((y * 2 + (k >> 1)) * s * 2 + x * 2 + (k & 1)) * 4;
          const a = from[at + 3] + 1e-3;
          sum += a;
          for (let c = 0; c < 3; c++) next[to + c] += from[at + c] * a;
        }
        for (let c = 0; c < 3; c++) next[to + c] /= sum;
        next[to + 3] = sum / 4;
      }
    }
    let [low, high] = [0.5, 4];
    for (let i = 0; i < 12; i++) {
      const middle = (low + high) / 2;
      if (share(next, middle) < goal) low = middle;
      else high = middle;
    }
    // Once a whole twig is only a few texels, its mean says more than its shape.
    if (size / s > tile / 8) high = Math.min(high, 1.2);
    const data = Uint8Array.from(next, (v, i) => Math.min(255, Math.round(i % 4 === 3 ? v * high : v)));
    chain.push({ data, width: s, height: s });
    from = next;
  }
  return chain;
}
