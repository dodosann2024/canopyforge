import type { Quality } from "./types";

export interface QualityBudget {
  maxNodes: number;
  maxLeaves: number;
  budScale: number;
  twigPasses: number;
  leavesPerTwig: number;
  radialTrunk: number;
  radialBranch: number;
  radialTwig: number;
  leafShadows: boolean;
  shadowMap: number;
}

export const QUALITY_BUDGET: Record<Quality, QualityBudget> = {
  low: {
    maxNodes: 42000,
    maxLeaves: 64000,
    budScale: 1.05,
    twigPasses: 3,
    leavesPerTwig: 8,
    radialTrunk: 8,
    radialBranch: 5,
    radialTwig: 3,
    leafShadows: false,
    shadowMap: 1024,
  },
  medium: {
    maxNodes: 98000,
    maxLeaves: 150000,
    budScale: 1.45,
    twigPasses: 4,
    leavesPerTwig: 12,
    radialTrunk: 12,
    radialBranch: 6,
    radialTwig: 4,
    leafShadows: false,
    shadowMap: 2048,
  },
  high: {
    maxNodes: 150000,
    maxLeaves: 210000,
    budScale: 1.8,
    twigPasses: 5,
    leavesPerTwig: 14,
    radialTrunk: 16,
    radialBranch: 8,
    radialTwig: 5,
    leafShadows: true,
    shadowMap: 4096,
  },
};

export function resolveQuality(quality: Quality | undefined): Quality {
  return quality === "low" || quality === "high" ? quality : "medium";
}
