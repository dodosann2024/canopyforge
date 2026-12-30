import type { Quality } from "./types";

export interface QualityBudget {
  /** Branch joints simulated on the CPU. */
  joints: number;
  /** Leaves drawn on each shoot. Fewer leaves are drawn larger so the crown keeps its density. */
  leavesPerShoot: number;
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
