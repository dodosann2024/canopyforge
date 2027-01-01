import { SPECIES } from "./species";
import type { SpeciesId } from "./types";

/**
 * The leaf year. Time of year runs from 0 (1 January) to 1 (31 December).
 * Every leaf follows the same calendar with its own offsets, so a crown turns
 * leaf by leaf. The vertex shader evaluates the same formulas (see shaders.ts).
 */
export const LEAF_YEAR = {
  /** Buds start to swell. */
  swell: 0.15,
  /** First buds break, and how much later the last ones do. */
  bud: 0.215,
  budSpread: 0.07,
  /** From bud break to a full-size leaf. */
  grow: 0.11,
  /** First leaves start to turn, and how much later the last ones do. */
  turn: 0.68,
  turnSpread: 0.1,
  /** From green to full colour. */
  colour: 0.055,
  /** From the start of turning until the leaf dries, and how long that takes. */
  dry: 0.055,
  dryTime: 0.075,
  /** From the start of turning until the leaf lets go, and its spread. */
  fall: 0.075,
  fallSpread: 0.08,
} as const;

/** Flowers of a cherry. They come before the leaves, and each leaf opens where a flower has let go. */
export const BLOSSOM = {
  open: 0.236,
  openSpread: 0.024,
  /** From a closed bud to an open flower. */
  grow: 0.014,
  fall: 0.292,
  fallSpread: 0.034,
  /** From the fall of a flower to a full-size leaf. */
  leaf: 0.09,
} as const;

/** Time of year by which every leaf of a deciduous tree is down. */
export const BARE_FROM = LEAF_YEAR.turn + LEAF_YEAR.turnSpread + LEAF_YEAR.fall + LEAF_YEAR.fallSpread;

/** What sets one leaf apart from the others on the same tree. */
export interface LeafTraits {
  /** 0..1, place in the order of turning. */
  early: number;
  /** 0..1, independent of `early`. */
  late: number;
  /** 0 yellow .. 1 red. */
  hue: number;
  /** Brightness factor around 1. */
  tone: number;
}

/** Where a leaf is in its life at a time of year. */
export interface LeafStage {
  /** Bud size, 0 in winter, 1 just before it breaks. */
  bud: number;
  /** 0 closed bud, 1 full-size leaf. */
  grow: number;
  /** 0 green, 1 full autumn colour. */
  turn: number;
  /** 0 supple, 1 brown and curled. */
  dry: number;
  /** 0 no flower, 1 open flower. Only for species that blossom before their leaves. */
  blossom?: number;
}

/** Linear red, green and blue, 0..1. */
export type Rgb = [number, number, number];

const fract = (v: number): number => v - Math.floor(v);
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Wrap any time to 0..1. */
export function wrapYear(time: number): number {
  return fract(time);
}

/** Conifers, palms and boxwood keep their leaves. */
export function isEvergreen(species: SpeciesId): boolean {
  return species === "pine" || SPECIES[species].evergreen === true;
}

/**
 * Traits of one leaf. The same input always gives the same leaf.
 * @param phase random number of the shoot, 0..1
 * @param id index of the leaf on its shoot
 * @param light skylight on the shoot, 0..1
 * @param x shoot position in tree space; neighbouring shoots turn together
 */
export function leafTraits(phase: number, id: number, light: number, x: number, y: number, z: number): LeafTraits {
  const seed = fract(phase * 0.731 + id * 0.618);
  const other = fract(seed * 7.31 + phase);
  const patch = 0.5 + 0.25 * (Math.sin(x * 0.83 + y * 0.41 + 1.7) + Math.sin(z * 0.77 - y * 0.53 + 0.4));
  return {
    early: clamp01(other * 0.36 + phase * 0.22 + patch * 0.42 + (0.5 - light) * 0.16),
    late: seed,
    hue: clamp01(fract(seed * 5.17 + phase * 3.1) * 0.62 + (1 - patch) * 0.5 - 0.06),
    tone: 0.72 + 0.56 * seed,
  };
}

/** State of one attached leaf at a time of year. */
export function leafStage(time: number, traits: LeafTraits, evergreen = false, blossoms = false): LeafStage {
  if (evergreen) return { bud: 0, grow: 1, turn: 0, dry: 0 };
  const Y = LEAF_YEAR;
  const falls = blossomDropTime(traits);
  const opens = blossoms ? falls : Y.bud + Y.budSpread * traits.late;
  const turns = Y.turn + Y.turnSpread * traits.early;
  const flowers = BLOSSOM.open + BLOSSOM.openSpread * traits.early;
  return {
    bud: smooth(Y.swell, blossoms ? flowers : opens, time),
    grow: smooth(opens, opens + (blossoms ? BLOSSOM.leaf : Y.grow), time),
    turn: smooth(turns, turns + Y.colour, time),
    dry: smooth(turns + Y.dry, turns + Y.dry + Y.dryTime, time),
    ...(blossoms ? { blossom: time < falls ? smooth(flowers, flowers + BLOSSOM.grow, time) : 0 } : {}),
  };
}

/** Time of year at which a flower lets go in still air. */
export function blossomDropTime(traits: LeafTraits): number {
  return BLOSSOM.fall + BLOSSOM.fallSpread * (traits.late * 0.7 + traits.early * 0.3);
}

/** Time of year at which a leaf lets go in still air. Above 1 for evergreens. */
export function leafDropTime(traits: LeafTraits, evergreen = false): number {
  if (evergreen) return 2;
  const Y = LEAF_YEAR;
  return Y.turn + Y.turnSpread * traits.early + Y.fall + Y.fallSpread * traits.late;
}

/** Autumn colours of a species, linear RGB. */
export interface AutumnPalette {
  /** First colour after green. */
  yellow: Rgb;
  /** Middle of the range. */
  orange: Rgb;
  /** Far end of the range. */
  red: Rgb;
  /** Colour of a dry leaf. */
  brown: Rgb;
}

export const AUTUMN: AutumnPalette = {
  yellow: [0.6, 0.375, 0.035],
  orange: [0.52, 0.17, 0.022],
  red: [0.36, 0.05, 0.018],
  brown: [0.15, 0.072, 0.032],
};

/** How far a species leans toward red, added to each leaf's hue. */
export const AUTUMN_LEAN: Partial<Record<SpeciesId, number>> = { sycamore: 0, oak: 0.2, pine: 0, birch: -0.35, willow: -0.3 };

export function autumnLean(species: SpeciesId): number {
  return SPECIES[species].autumn?.lean ?? AUTUMN_LEAN[species] ?? 0;
}

/** Autumn colours of a species. */
export function autumnPalette(species: SpeciesId): AutumnPalette {
  return { ...AUTUMN, ...SPECIES[species].autumn };
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Mean linear colour of a leaf. Falling leaves use it to match the ones still on the tree. */
export function leafColour(stage: LeafStage, traits: LeafTraits, green: Rgb, lean = 0, palette: AutumnPalette = AUTUMN): Rgb {
  const { yellow, orange, red, brown } = palette;
  const hue = clamp01(traits.hue + lean);
  const full = hue < 0.5 ? mix(yellow, orange, hue * 2) : mix(orange, red, hue * 2 - 1);
  // Chlorophyll fades first, so every leaf passes through yellow.
  const turning = stage.turn < 0.5 ? mix(green, yellow, stage.turn * 2) : mix(yellow, full, stage.turn * 2 - 1);
  const c = mix(turning, brown, stage.dry * 0.85);
  return [c[0] * traits.tone, c[1] * traits.tone, c[2] * traits.tone];
}

/** Share of a deciduous crown's full leaf area at a time of year, 0..1. */
export function foliageShare(time: number, evergreen = false, blossoms = false): number {
  if (evergreen) return 1;
  const Y = LEAF_YEAR;
  const t = wrapYear(time);
  const B = BLOSSOM;
  const spring = blossoms
    ? Math.max(0.6 * smooth(B.open, B.open + B.openSpread + B.grow, t), smooth(B.fall, B.fall + B.fallSpread + B.leaf, t))
    : smooth(Y.bud, Y.bud + Y.budSpread + Y.grow, t);
  return spring * (1 - smooth(Y.turn + Y.fall, BARE_FROM, t));
}

/** Typical air temperature in °C at a time of year in a temperate climate. */
export function seasonTemperature(time: number): number {
  return 10.5 - 13.5 * Math.cos((wrapYear(time) - 0.045) * Math.PI * 2);
}

/** Weather that suits a time of year: snow in winter, showers in spring, wind in autumn. */
export function seasonWeather(time: number): { rain: number; snow: number; wind: number } {
  const t = wrapYear(time);
  const pulse = (at: number, width: number): number => {
    const d = Math.abs(fract(t - at + 0.5) - 0.5);
    return 1 - smooth(width * 0.5, width, d);
  };
  return {
    rain: Math.max(pulse(0.3, 0.03) * 0.45, pulse(0.5, 0.028) * 0.95, pulse(0.655, 0.02) * 0.5),
    snow: Math.max(pulse(0.985, 0.035) * 0.75, pulse(0.07, 0.03) * 0.9),
    wind: 4 + pulse(0.83, 0.06) * 9 + pulse(0.5, 0.03) * 7 + pulse(0.115, 0.018) * 13,
  };
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Calendar date for a time of year. Months count from 1. */
export function yearDate(time: number): { month: number; day: number } {
  let day = Math.min(364, Math.floor(wrapYear(time) * 365));
  for (let m = 0; m < 12; m++) {
    if (day < MONTH_DAYS[m]) return { month: m + 1, day: day + 1 };
    day -= MONTH_DAYS[m];
  }
  return { month: 12, day: 31 };
}
