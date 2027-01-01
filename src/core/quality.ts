import type { Quality } from "./types";

/** What a quality level spends on a single tree. */
export interface QualityBudget {
  /** Branch joints simulated on the CPU. */
  joints: number;
  /** Leaves drawn on each shoot. Fewer leaves are drawn larger so the crown keeps its density. */
  leavesPerShoot: number;
  /** Size of the drawn leaves relative to real ones. */
  leafScale: number;
  /** Fold leaves along the midrib (4 triangles instead of 2). */
  foldedLeaves: boolean;
  /** Draw the stalks behind the leaves. They are always drawn on a bare skeleton. */
  stalks: boolean;
  /** Keep every n-th ring along thin twigs. Infinity draws each as one straight piece. */
  twigStep: number;
  /** Radial segments for trunk base, trunk, limb, branch and twig. 2 makes a flat strip. */
  radial: [number, number, number, number, number];
  /** Share of the shoots, outermost first, that cast shadows. */
  shadowShare: number;
  /** Suggested shadow map size for the scene's main light. */
  shadowMap: number;
}

/** Quality changes how the same tree is drawn. It never changes its shape. */
export const QUALITY_BUDGET: Record<Quality, QualityBudget> = {
  mobile: { joints: 1200, leavesPerShoot: 3, leafScale: 1.75, foldedLeaves: false, stalks: false, twigStep: Infinity, radial: [18, 10, 6, 3, 2], shadowShare: 0.5, shadowMap: 1024 },
  low: { joints: 2000, leavesPerShoot: 5, leafScale: 1.42, foldedLeaves: false, stalks: false, twigStep: 3, radial: [24, 12, 7, 4, 3], shadowShare: 1, shadowMap: 1024 },
  medium: { joints: 4500, leavesPerShoot: 9, leafScale: 1.18, foldedLeaves: false, stalks: true, twigStep: 2, radial: [40, 20, 9, 5, 3], shadowShare: 1, shadowMap: 2048 },
  high: { joints: 8000, leavesPerShoot: 18, leafScale: 1, foldedLeaves: true, stalks: true, twigStep: 1, radial: [64, 28, 12, 6, 4], shadowShare: 1, shadowMap: 4096 },
};

/** What a quality level spends on loose leaves, snow and rain. */
export interface EffectBudget {
  /** Loose leaves in the air at most. */
  airLeaves: number;
  /** Leaves lying on the ground at most. */
  groundLeaves: number;
  /** Snowflakes drawn at full intensity. */
  flakes: number;
  /** Raindrops drawn at full intensity. */
  drops: number;
  /** Splashes on the ground at full rain. */
  splashes: number;
  /** Lumps of snow in the air at most. */
  clumps: number;
  /** Clouds of snow dust in the air at most. */
  puffs: number;
  /** Drips falling from wet branches at most. */
  drips: number;
  /** Longest side of the picture that puddles reflect, in pixels. */
  mirror: number;
  /** Rings of the raised snow on the ground. */
  blanket: number;
}

/** Limits for season and weather effects. Nothing here is allocated until an effect is used. */
export const EFFECT_BUDGET: Record<Quality, EffectBudget> = {
  mobile: { airLeaves: 1000, groundLeaves: 2600, flakes: 2600, drops: 2200, splashes: 350, clumps: 140, puffs: 70, drips: 120, mirror: 320, blanket: 36 },
  low: { airLeaves: 3500, groundLeaves: 7000, flakes: 6500, drops: 5500, splashes: 900, clumps: 350, puffs: 180, drips: 260, mirror: 448, blanket: 48 },
  medium: { airLeaves: 6800, groundLeaves: 12500, flakes: 13000, drops: 12000, splashes: 1800, clumps: 700, puffs: 320, drips: 500, mirror: 640, blanket: 64 },
  high: { airLeaves: 12000, groundLeaves: 22000, flakes: 24000, drops: 22000, splashes: 3200, clumps: 1200, puffs: 550, drips: 900, mirror: 1024, blanket: 88 },
};
