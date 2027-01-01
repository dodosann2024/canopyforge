import { AUTUMN, autumnLean, autumnPalette, BLOSSOM, isEvergreen, LEAF_YEAR, type Rgb } from "../core/season";
import { SPECIES } from "../core/species";
import type { SpeciesId } from "../core/types";
import { barkMean, paintBark } from "../three/bark";
import { CARD_TILES, makeCardTexture } from "../three/forestCard";
import { BARK_SCAN } from "../three/textures";

/**
 * The leaf picture of a file holds the twigs of the live forest several times over, side by side. Each copy
 * is at a different point of turning, so a crown still changes colour in patches.
 */
export const PATCHES = 2;

/** Mean linear colour of the bundled bark scan. */
const SCAN_MEAN: Rgb = [0.123, 0.098, 0.078];
/** Light that shines through leaves in the live tree, as a share of what the picture adds for it. */
const THROUGH = 0.6;

/** Stands for no leaf in a table of colours. */
const NONE: Rgb = [0, 0, 0];

const fract = (v: number): number => v - Math.floor(v);
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const times = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];

const toSrgb = (v: number): number => Math.round(255 * clamp01(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

/**
 * Colour of one point on a leaf at a time of year, or null where there is no leaf.
 * Follows `cfLeaf` in three/forestShaders.ts.
 */
function leafAt(species: SpeciesId, year: number | null, own: number, mid: number, patchy: number): Rgb | null {
  const { look, blossom } = SPECIES[species];
  const other = fract(own * 7.31 + 0.5);
  const tone = 0.72 + 0.56 * own;
  const times3 = (c: Rgb, k: Rgb): Rgb => [c[0] * k[0], c[1] * k[1], c[2] * k[2]];
  let green = times(look.leaf, tone);
  green = mix(green, times3(green, [1.55, 1.18, 0.62]), smooth(0.72, 1, other) * 0.75);
  green = mix(green, times3(green, [0.72, 0.92, 1.12]), smooth(0.35, 0, other) * 0.55);
  let through = times(look.leafThrough, tone);
  const lit = (): Rgb => mix(green, through, THROUGH);
  if (year === null || isEvergreen(species)) return lit();

  const Y = LEAF_YEAR;
  const { yellow, orange, red } = autumnPalette(species);
  const early = clamp01(other * 0.58 + patchy * 0.42);
  const hue = clamp01(fract(own * 5.17) * 0.5 + (1 - patchy) * 0.35 + autumnLean(species));
  const turns = Y.turn + Y.turnSpread * early;
  const opens = Y.bud + Y.budSpread * own;
  let grown = smooth(opens, opens + Y.grow, year);
  let flower = 0;
  if (blossom) {
    const falls = BLOSSOM.fall + BLOSSOM.fallSpread * (own * 0.7 + early * 0.3);
    const buds = BLOSSOM.open + BLOSSOM.openSpread * early;
    flower = year < falls ? smooth(buds, buds + BLOSSOM.grow, year) : 0;
    grown = flower > 0 ? flower : smooth(falls, falls + BLOSSOM.leaf, year);
  }
  if (mid < 1 - grown * 1.1 || year > turns + Y.fall + Y.fallSpread * own) return null;
  if (flower > 0) return times(times3(mix([0.66, 0.26, 0.42], [0.95, 0.72, 0.83], smooth(0.75, 0.1, mid)), look.flower?.tint ?? [1, 1, 1]), 0.8 + 0.3 * own);

  const turned = smooth(turns, turns + Y.colour, year);
  const dried = smooth(turns + Y.dry, turns + Y.dry + Y.dryTime, year);
  const fresh = times([0.15, 0.205, 0.034], tone);
  green = mix(fresh, green, smooth(0.45, 1, grown));
  through = mix(times(fresh, 1.5), through, smooth(0.45, 1, grown));
  const creep = clamp01(turned * 1.55 - 0.55 * mid);
  const full = hue < 0.5 ? mix(yellow, orange, hue * 2) : mix(orange, red, hue * 2 - 1);
  const turning = times(mix(yellow, full, smooth(0.4, 1, creep)), tone);
  green = mix(green, turning, smooth(0, 0.55, creep));
  through = mix(through, times(turning, 1.45), smooth(0, 0.55, creep));
  const dead = clamp01(dried * 1.6 - 0.6 * mid);
  green = mix(green, times(AUTUMN.brown, tone), dead * 0.9);
  through = mix(through, times(AUTUMN.brown, tone * 0.8), dead * 0.9);
  return lit();
}

/** Twigs of a species without any colour, as the live forest has them. */
export interface Twigs {
  data: Uint8Array;
  /** Pixels along each side. */
  size: number;
}

/** @param size side of the finished leaf picture in pixels */
export function drawTwigs(species: SpeciesId, size: number): Twigs {
  const texture = makeCardTexture(species, (size / PATCHES) * 2);
  const { data, width } = texture.image as unknown as { data: Uint8Array; width: number };
  texture.dispose();
  return { data, size: width };
}

/** Leaves in the colours of a time of year. Null when the tree is bare. */
export function paintLeaves(species: SpeciesId, year: number | null, twigs: Twigs, size: number): Uint8Array | null {
  const { data, size: fine } = twigs;
  const block = size / PATCHES;
  const twig: Rgb = SPECIES[species].look.twig ?? [0.08, 0.063, 0.048];
  const out = new Uint8Array(size * size * 4);
  const sum: [number, number, number, number] = [0, 0, 0, 0];
  for (let patch = 0; patch < PATCHES * PATCHES; patch++) {
    // The same few thousand mixtures come up again and again.
    const known: Rgb[] = [];
    const patchy = 0.14 + (0.72 * patch) / (PATCHES * PATCHES - 1);
    const shift = patch * 0.37;
    // The thinnest twigs hang on leaves, so they come and go with them.
    const wood = year === null || leafAt(species, year, fract(shift + 0.43), 0.9, patchy) ? twig : null;
    for (let y = 0; y < block; y++) {
      for (let x = 0; x < block; x++) {
        // Two by two fine pixels make one, so that leaves get a soft rim.
        let [r, g, b, n] = [0, 0, 0, 0];
        for (let k = 0; k < 4; k++) {
          const at = ((y * 2 + (k >> 1)) * fine + x * 2 + (k & 1)) * 4;
          if (data[at + 3] < 128) continue;
          const [own, middle] = [data[at + 1], data[at + 2]];
          let c = wood;
          if (middle > 43) {
            const key = own * 256 + middle;
            const colour = (known[key] ??= leafAt(species, year, fract(own / 255 + shift), clamp01((middle / 255 - 0.353) / 0.647), patchy) ?? NONE);
            c = colour === NONE ? null : times(colour, data[at] / 255);
          }
          if (!c) continue;
          r += c[0];
          g += c[1];
          b += c[2];
          n++;
        }
        if (n === 0) continue;
        const to = ((Math.floor(patch / PATCHES) * block + y) * size + (patch % PATCHES) * block + x) * 4;
        out.set([toSrgb(r / n), toSrgb(g / n), toSrgb(b / n), Math.round((n / 4) * 255)], to);
        [r, g, b].forEach((v, c) => (sum[c] += v));
        sum[3] += n;
      }
    }
  }
  // A few leaves that hang on are not worth a mesh.
  if (sum[3] < size * size * 4 * 0.002) return null;
  const mean = sum.slice(0, 3).map((v) => toSrgb(v / sum[3]));
  for (let i = 0; i < out.length; i += 4) if (out[i + 3] === 0) out.set(mean, i);
  return out;
}

/** Normal map for the leaf picture. Leaves of one card face different ways, or the card would show as a flat patch. */
export function paintLeafNormals({ data, size: fine }: Twigs, size: number): Uint8Array {
  const block = size / PATCHES;
  const step = fine / block;
  const out = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = ((y % block) * step * fine + (x % block) * step) * 4;
      const turn = (data[at + 1] / 255) * 43.98;
      const lean = data[at + 3] >= 128 && data[at + 2] > 43 ? 0.55 : 0;
      const long = Math.hypot(lean, 1);
      out[(y * size + x) * 4] = Math.round(127.5 + (127.5 * lean * Math.cos(turn)) / long);
      out[(y * size + x) * 4 + 1] = Math.round(127.5 + (127.5 * lean * Math.sin(turn)) / long);
      out[(y * size + x) * 4 + 2] = Math.round(127.5 + 127.5 / long);
    }
  }
  return out;
}

/** Twigs along each side of the picture for one patch. */
export const TWIG_TILES = CARD_TILES;

/** PNG or JPEG files for the trunk. */
export interface BarkImages {
  /** Colour. It has to tile in both directions. */
  map: Uint8Array;
  /** Normal map that matches it. */
  normalMap?: Uint8Array;
}

/** Bark as pixels or as finished files, with its mean linear colour. */
export interface Bark {
  map: Uint8Array | null;
  normalMap: Uint8Array | null;
  /** Side in pixels when the two are bare RGBA pixels. */
  pixels: number;
  mean: Rgb;
}

export async function barkFor(species: SpeciesId, given: BarkImages | undefined, size: number): Promise<Bark> {
  if (given) return { map: given.map, normalMap: given.normalMap ?? null, pixels: 0, mean: SCAN_MEAN };
  const own = paintBark(species);
  if (own) {
    const side = (own.map.image as { width: number }).width;
    // The first row of a painted picture is its bottom, and that of a file its top.
    const pixels = (t: unknown): Uint8Array => {
      const { data } = (t as { image: { data: Uint8Array } }).image;
      const out = new Uint8Array(data.length);
      for (let y = 0; y < side; y++) out.set(data.subarray(y * side * 4, (y + 1) * side * 4), (side - 1 - y) * side * 4);
      return out;
    };
    return { map: pixels(own.map), normalMap: pixels(own.normalMap), pixels: side, mean: barkMean(species)! };
  }
  // Only browsers can open the bundled scan. Elsewhere the wood keeps its plain colour.
  if (typeof createImageBitmap === "undefined") return { map: null, normalMap: null, pixels: 0, mean: SCAN_MEAN };
  const [map, normalMap] = await Promise.all([BARK_SCAN.map, BARK_SCAN.normalMap].map((url) => scan(url, size)));
  return { map, normalMap, pixels: 0, mean: SCAN_MEAN };
}

async function scan(url: string, size: number): Promise<Uint8Array> {
  const picture = await createImageBitmap(await (await fetch(url)).blob());
  const offscreen = typeof OffscreenCanvas !== "undefined";
  const canvas = offscreen ? new OffscreenCanvas(size, size) : Object.assign(document.createElement("canvas"), { width: size, height: size });
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  ctx.drawImage(picture, 0, 0, size, size);
  picture.close();
  const type = { type: "image/jpeg", quality: 0.9 };
  const blob = "toBlob" in canvas ? await new Promise<Blob | null>((done) => canvas.toBlob(done, type.type, type.quality)) : await (canvas as OffscreenCanvas).convertToBlob(type);
  if (!blob) throw new Error("the bark could not be saved as an image");
  return new Uint8Array(await blob.arrayBuffer());
}
