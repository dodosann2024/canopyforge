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
  /** Keep every n-th ring along thin twigs. */
  twigStep: number;
  /** Radial segments for trunk base, trunk, limb, branch and twig. */
  radial: [number, number, number, number, number];
  /** Suggested shadow map size for the scene's main light. */
  shadowMap: number;
}

/** Quality changes how the same tree is drawn. It never changes its shape. */
export const QUALITY_BUDGET: Record<Quality, QualityBudget> = {
  low: { joints: 2000, leavesPerShoot: 5, leafScale: 1.36, foldedLeaves: false, stalks: false, twigStep: 3, radial: [24, 12, 7, 4, 3], shadowMap: 1024 },
  medium: { joints: 4500, leavesPerShoot: 9, leafScale: 1.14, foldedLeaves: false, stalks: true, twigStep: 2, radial: [40, 20, 9, 5, 3], shadowMap: 2048 },
  high: { joints: 8000, leavesPerShoot: 18, leafScale: 0.92, foldedLeaves: true, stalks: true, twigStep: 1, radial: [64, 28, 12, 6, 4], shadowMap: 4096 },
};
