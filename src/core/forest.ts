import { monumentReach } from "./monument";
import { defaultParams } from "./params";
import { SPECIES } from "./species";
import { Rng, hashSeed } from "./rng";
import type { Quality, SpeciesId, TreeParams } from "./types";

/** Side of a square, width and depth of a rectangle, or the radius of a circle, in metres. Centred on the origin. */
export type ForestArea = number | [number, number] | { radius: number };

/** One kind of tree in a forest. */
export interface ForestSpecies {
  /** Species preset. */
  species: SpeciesId;
  /** Share of the trees, relative to the other kinds. */
  weight?: number;
  /** Age in years, or a range that the grown variants spread over. */
  age?: number | [number, number];
  /** How many different trees to grow of this kind. */
  variants?: number;
  /** Size range of this kind. Overrides the range of the forest. */
  scale?: [number, number];
  /** Any other growth parameter. */
  params?: Partial<TreeParams>;
}

/** A tree put down by hand. */
export interface ForestPlacement {
  /** Position x in metres. */
  x: number;
  /** Position z in metres. */
  z: number;
  /** Ground height. Defaults to `height(x, z)`. */
  y?: number;
  /** Heading in radians. Random by default. */
  yaw?: number;
  /** Size factor. Random within the range of the forest by default. */
  scale?: number;
  /** Index into the grown trees, see `forestTrees`. */
  tree?: number;
}

/** Where the trees of a forest stand. */
export interface ScatterOptions {
  /** Number of trees. Fewer are placed if `spacing` or `keep` leave no room. */
  count?: number;
  /** Size of the forest. The default side is worked out from `count`. */
  area?: ForestArea;
  /** Shortest distance between two trunks in metres. By default trees spread evenly over the area. */
  spacing?: number;
  /** Smallest and largest size factor. Defaults to 0.8 and 1.15. */
  scale?: [number, number];
  /** Ground height at a point. */
  height?: (x: number, z: number) => number;
  /** Chance from 0 to 1 that a tree may stand at a point; use it for paths, lakes or thinning. */
  keep?: (x: number, z: number) => number | boolean;
  /** Circles without trees. */
  clearings?: { x: number; z: number; radius: number }[];
  /** Exact positions instead of a random scatter. */
  placements?: ForestPlacement[];
}

/** Which trees to grow for a forest, and where they stand. */
export interface ForestPlan extends ScatterOptions {
  /** Kinds of trees. Defaults to sycamores. */
  species?: SpeciesId | (SpeciesId | ForestSpecies)[];
  /** Different trees to grow in total. More look less repetitive but take longer to grow and use more memory. */
  variants?: number;
  /** Same seed and options, same forest. */
  seed?: number;
}

/** A tree to grow and how it is used. */
export interface ForestTree {
  /** Parameters for `growTree`. */
  params: TreeParams;
  /** Share of the placed trees, all shares add up to 1. */
  weight: number;
  /** Size range of this kind, if it has its own. */
  scale?: [number, number];
}

/** Where every tree stands, as flat arrays. */
export interface ForestLayout {
  /** Number of trees. */
  count: number;
  /** xyz of the foot of each tree. */
  position: Float32Array;
  /** Heading per tree in radians. */
  yaw: Float32Array;
  /** Size factor per tree. */
  scale: Float32Array;
  /** Which of the grown trees it is. */
  tree: Uint16Array;
  /** Random number per tree, 0..1. */
  seed: Float32Array;
}

const DEFAULT_COUNT = 200;
const DEFAULT_AGE: [number, number] = [20, 34];
const DEFAULT_SCALE: [number, number] = [0.8, 1.15];

/** Quality levels differ in how much is drawn, never in where the trees stand. */
export interface ForestBudget {
  /** Trees grown when a plan does not say how many. */
  variants: number;
  /** Leaf cards of a tree seen from close by. */
  cards: number;
  /** Triangles of the wood of one tree, near and far. */
  wood: [number, number];
  /** Ceiling for the triangles of all tree meshes in view. Detail drops everywhere before it is exceeded. */
  triangles: number;
  /** Height in pixels from which a tree gets its full detail. */
  fullPixels: number;
  /** Height in pixels below which a tree is drawn from its impostor. */
  impostorPixels: number;
  /** Views along each side of an impostor atlas. */
  views: number;
  /** Pixels along each side of one view in an impostor atlas. */
  tile: number;
  /** Pixels along each side of the leaf card texture. */
  cardTexture: number;
  /** Trees this close to the camera's focus cast real shadows, in metres. */
  shadowRange: number;
  /** Size of the shadow map that `aimShadow` sets. */
  shadowMap: number;
  /** Leaves in the air in autumn. */
  leaves: number;
}

/** Limits of every quality level for a whole forest. */
export const FOREST_BUDGET: Record<Quality, ForestBudget> = {
  mobile: { variants: 3, cards: 4200, wood: [4200, 1000], triangles: 170_000, fullPixels: 900, impostorPixels: 170, views: 8, tile: 80, cardTexture: 512, shadowRange: 26, shadowMap: 1024, leaves: 260 },
  low: { variants: 4, cards: 8000, wood: [8000, 1800], triangles: 420_000, fullPixels: 900, impostorPixels: 160, views: 8, tile: 104, cardTexture: 512, shadowRange: 36, shadowMap: 1536, leaves: 600 },
  medium: { variants: 5, cards: 17000, wood: [16000, 3000], triangles: 1_200_000, fullPixels: 850, impostorPixels: 150, views: 8, tile: 128, cardTexture: 1024, shadowRange: 48, shadowMap: 2048, leaves: 1200 },
  high: { variants: 6, cards: 30000, wood: [30000, 5000], triangles: 3_000_000, fullPixels: 850, impostorPixels: 170, views: 10, tile: 160, cardTexture: 1024, shadowRange: 64, shadowMap: 4096, leaves: 2400 },
};

/** Share of a tree's leaf cards in each mesh level. A level only has to hold what its trees may show. */
export const MESH_LEVELS = [1, 0.42, 0.16] as const;
/** An impostor fades in over this share of the distance at which it takes over. */
const FADE = 0.16;

/**
 * The trees a plan needs. Grow them with `growTree`, for example in workers,
 * and pass the results to `createForest` in the same order.
 */
export function forestTrees(plan: ForestPlan = {}, quality: Quality = "medium"): ForestTree[] {
  const listed = typeof plan.species === "string" ? [plan.species] : plan.species?.length ? plan.species : (["sycamore"] as SpeciesId[]);
  const kinds = listed.map((kind): ForestSpecies => (typeof kind === "string" ? { species: kind } : kind));
  const total = Math.max(kinds.length, Math.round(plan.variants ?? FOREST_BUDGET[quality].variants));
  const weights = kinds.map((kind) => Math.max(0, kind.weight ?? 1));
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const shares = share(total, weights);
  const seed = plan.seed ?? 1;
  return kinds.flatMap((kind, k) => {
    const n = Math.max(1, Math.round(kind.variants ?? shares[k]));
    const [youngest, oldest] = typeof kind.age === "number" ? [kind.age, kind.age] : (kind.age ?? usualAge(kind.species));
    return Array.from({ length: n }, (_, i): ForestTree => {
      const age = Math.max(1, Math.round(n === 1 ? (youngest + oldest) / 2 : youngest + ((oldest - youngest) * i) / (n - 1)));
      const params = { ...defaultParams(kind.species), age, seed: hashSeed(seed, k * 101 + i + 1) % 100000, ...kind.params, species: kind.species };
      return { params, weight: weights[k] / sum / n, scale: kind.scale };
    });
  });
}

/** Trees of the newer presets stand at their best around the age of the preset: a shrub at 8, a maple at 35. */
function usualAge(species: SpeciesId): [number, number] {
  const { habit, params } = SPECIES[species];
  // The first five presets keep the forest ages of 0.1, even when a habit fills the crown.
  if (!habit || species === "sycamore") return DEFAULT_AGE;
  // The giants are at their full age already.
  return [Math.round(params.age * 0.72), Math.round(params.age * (habit.form?.kind === "monument" ? 1 : 1.15))];
}

/** Split `total` by weight with at least one each. */
function share(total: number, weights: number[]): number[] {
  const out = weights.map(() => 1);
  for (let left = total - weights.length; left > 0; left--) {
    let best = 0;
    for (let k = 1; k < out.length; k++) if (weights[k] / out[k] > weights[best] / out[best]) best = k;
    out[best]++;
  }
  return out;
}

/** Spread trees over an area. The same plan always gives the same forest. */
export function scatterForest(plan: ForestPlan, trees: (Pick<ForestTree, "weight" | "scale"> & Partial<Pick<ForestTree, "params">>)[]): ForestLayout {
  const seed = plan.seed ?? 1;
  const spots = plan.placements ?? spread(plan, new Rng(hashSeed(seed, 4001)));
  const rng = new Rng(hashSeed(seed, 4003));
  const n = spots.length;
  const out: ForestLayout = { count: n, position: new Float32Array(n * 3), yaw: new Float32Array(n), scale: new Float32Array(n), tree: new Uint16Array(n), seed: new Float32Array(n) };
  const reach = trees.map(({ params }) => {
    const form = params && SPECIES[params.species].habit?.form;
    return form?.kind === "monument" ? monumentReach(form) : 0;
  });
  const common = reach.flatMap((r, k) => (r === 0 ? k : []));
  const giants: number[] = [];
  spots.forEach((spot: ForestPlacement, i) => {
    // Draw every number, so that fixing one property of a tree does not change the others.
    const [pick, yaw, size, own] = [rng.next(), rng.next(), rng.next(), rng.next()];
    let tree = 0;
    for (let left = pick; tree < trees.length - 1 && (left -= trees[tree].weight) > 0; ) tree++;
    // Two giants do not grow into each other while something smaller can take the place.
    if (reach[tree] > 0 && common.length > 0 && giants.some((k) => Math.hypot(spots[k].x - spot.x, spots[k].z - spot.z) < (reach[tree] + reach[out.tree[k]]) * 0.8)) tree = common[Math.floor(own * common.length)];
    if (spot.tree !== undefined) tree = Math.min(trees.length - 1, Math.max(0, Math.round(spot.tree)));
    if (reach[tree] > 0) giants.push(i);
    const [small, large] = trees[tree]?.scale ?? plan.scale ?? DEFAULT_SCALE;
    out.position.set([spot.x, spot.y ?? plan.height?.(spot.x, spot.z) ?? 0, spot.z], i * 3);
    out.yaw[i] = spot.yaw ?? yaw * Math.PI * 2;
    out.scale[i] = spot.scale ?? small + (large - small) * size;
    out.tree[i] = tree;
    out.seed[i] = own;
  });
  return out;
}

/** Usual distance between two trunks. Bushes alone stand closer together than trees, and giants need room. */
export function usualPitch({ species }: Pick<ForestPlan, "species">): number {
  const kinds = (Array.isArray(species) ? species : species ? [species] : []).map((kind) => (typeof kind === "string" ? { species: kind } : kind) as ForestSpecies);
  const form = (kind: ForestSpecies) => SPECIES[kind.species].habit?.form;
  if (kinds.length > 0 && kinds.every((kind) => form(kind)?.kind === "bush")) return 3;
  let [surface, sum] = [0, 0];
  for (const kind of kinds) {
    const own = form(kind);
    const weight = Math.max(0, kind.weight ?? 1);
    surface += weight * (own?.kind === "monument" ? monumentReach(own) * 1.7 : 9) ** 2;
    sum += weight;
  }
  return sum > 0 ? Math.sqrt(surface / sum) : 9;
}

/** Random points that keep their distance. Every prefix of the list covers the whole area evenly. */
function spread(plan: ForestPlan, rng: Rng): { x: number; z: number }[] {
  const count = Math.max(0, Math.round(plan.count ?? DEFAULT_COUNT));
  const area = plan.area ?? Math.sqrt(count) * usualPitch(plan);
  const round = typeof area === "object" && !Array.isArray(area) ? area.radius : null;
  const [width, depth] = round !== null ? [round * 2, round * 2] : Array.isArray(area) ? area : [area as number, area as number];
  if (!(width > 0 && depth > 0) || count === 0) return [];
  const surface = round !== null ? Math.PI * round * round : width * depth;
  const out: { x: number; z: number }[] = [];
  let gap = plan.spacing ?? 0.78 * Math.sqrt(surface / count);
  const cells = new Map<string, number[]>();
  const cellOf = (v: number): number => Math.floor(v / Math.max(gap, 1e-3));
  const free = (x: number, z: number): boolean => {
    if (gap <= 0) return true;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const k of cells.get(`${cellOf(x) + i},${cellOf(z) + j}`) ?? []) if (Math.hypot(out[k].x - x, out[k].z - z) < gap) return false;
      }
    }
    return true;
  };
  const enter = (k: number): void => {
    const key = `${cellOf(out[k].x)},${cellOf(out[k].z)}`;
    cells.set(key, [...(cells.get(key) ?? []), k]);
  };
  for (let pass = 0; pass < 24 && out.length < count; pass++) {
    for (let tries = count * 24; tries > 0 && out.length < count; tries--) {
      const x = (rng.next() - 0.5) * width;
      const z = (rng.next() - 0.5) * depth;
      const luck = rng.next();
      if (round !== null && Math.hypot(x, z) > round) continue;
      if (plan.clearings?.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius)) continue;
      if (plan.keep && luck >= Number(plan.keep(x, z))) continue;
      if (!free(x, z)) continue;
      out.push({ x, z });
      enter(out.length - 1);
    }
    // An asked-for spacing is a promise. The automatic one gives way until everything fits.
    if (plan.spacing !== undefined) break;
    gap *= 0.86;
    cells.clear();
    for (let k = 0; k < out.length; k++) enter(k);
  }
  return out;
}

/** How one tree is drawn. */
export interface TreeDetail {
  /** Mesh level to use, -1 for none. */
  level: number;
  /** Share of the leaf cards shown, 0..1. Falls steadily with size, so levels change without a jump. */
  keep: number;
  /** How much of the tree the impostor shows. The mesh shows the rest. */
  impostor: number;
}

/** Detail for a tree that is `pixels` tall on screen. Writes into `out`. */
export function treeDetail(pixels: number, budget: Pick<ForestBudget, "fullPixels" | "impostorPixels">, out: TreeDetail): TreeDetail {
  const { fullPixels, impostorPixels } = budget;
  const start = impostorPixels * (1 + FADE);
  out.impostor = pixels >= start ? 0 : pixels <= impostorPixels ? 1 : (start - pixels) / (start - impostorPixels);
  const lowest = MESH_LEVELS[MESH_LEVELS.length - 1] * 0.75;
  const t = Math.min(1, Math.max(0, (pixels - impostorPixels) / (fullPixels - impostorPixels)));
  out.keep = lowest * Math.pow(1 / lowest, Math.pow(t, 0.8));
  out.level = -1;
  if (out.impostor < 1) for (let i = 0; i < MESH_LEVELS.length; i++) if (out.keep <= MESH_LEVELS[i] + 1e-6) out.level = i;
  return out;
}

/**
 * Scale for on-screen sizes that keeps the meshes within a triangle budget.
 * @param cost triangles needed when every size is multiplied by the argument; must not fall as it rises
 */
export function fitDetail(cost: (factor: number) => number, budget: number): number {
  if (cost(1) <= budget) return 1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 9; i++) {
    const middle = (low + high) / 2;
    if (cost(middle) <= budget) low = middle;
    else high = middle;
  }
  return low;
}

/** Wind speeds of the last half minute. Trees downwind feel a gust later, so it rolls through the forest. */
export class WindTrail {
  private readonly speeds: Float32Array;
  private readonly rate: number;
  private head = 0;
  private rest = 0;
  private filled = false;

  constructor(seconds = 32, rate = 30) {
    this.rate = rate;
    this.speeds = new Float32Array(Math.ceil(seconds * rate) + 2);
  }

  push(speed: number, dt: number): void {
    if (!this.filled) {
      this.speeds.fill(speed);
      this.filled = true;
    }
    const before = this.speeds[this.head];
    this.rest += Math.max(0, dt) * this.rate;
    const steps = Math.floor(this.rest);
    this.rest -= steps;
    const n = this.speeds.length;
    for (let i = 1; i <= Math.min(steps, n); i++) {
      this.head = (this.head + 1) % n;
      this.speeds[this.head] = before + ((speed - before) * i) / steps;
    }
  }

  /** Speed `delay` seconds ago. */
  at(delay: number): number {
    const n = this.speeds.length;
    const back = Math.min(n - 2, Math.max(0, delay) * this.rate + this.rest);
    const k = Math.floor(back);
    const a = this.speeds[(this.head - k + n) % n];
    const b = this.speeds[(this.head - k - 1 + n * 2) % n];
    return a + (b - a) * (back - k);
  }
}
